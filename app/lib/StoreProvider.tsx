"use client";
import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from "react";
import {BrowserStore, FolderStore, previousFolderSlot, rememberedFolder, type LoadResult, type Store} from "./storage";
import {DEFAULT_SETTINGS, parseProject, type Project, type Settings} from "./types";

/** "locked" means a folder was chosen before, but the browser needs the user to allow it again. */
type Status = "loading" | "ready" | "locked";

interface StoreValue {
  status: Status;
  projects: Project[];
  settings: Settings;
  folderName: string | null;
  /** A folder the user stopped using and can reopen. */
  previousFolder: string | null;
  folderSupported: boolean;
  /** Brave can use folders, but only after the user changes a browser setting. */
  blockedByBrave: boolean;
  error: string | null;
  warnings: string[];
  hasUnsaved: boolean;
  createProject(name: string): Project;
  updateProject(id: string, change: (project: Project) => Project): void;
  deleteProject(id: string): Promise<void>;
  updateSettings(change: Partial<Settings>): void;
  /** Resolves to true once a folder is open. */
  chooseFolder(): Promise<boolean>;
  reopenFolder(): Promise<void>;
  syncFolder(): Promise<boolean>;
  reconnectFolder(): Promise<void>;
  disconnectFolder(): Promise<void>;
  retrySave(): Promise<void>;
  importProjects(json: string): Promise<{added: number; skipped: number}>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function StoreProvider({children}: {children: ReactNode}) {
  const [status, setStatus] = useState<Status>("loading");
  const [projects, setProjects] = useState<Project[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [previousFolder, setPreviousFolder] = useState<string | null>(null);
  const [folderSupported, setFolderSupported] = useState(false);
  const [blockedByBrave, setBlockedByBrave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const store = useRef<Store | null>(null);
  const lockedHandle = useRef<FileSystemDirectoryHandle | null>(null);
  const previousHandle = useRef<FileSystemDirectoryHandle | null>(null);
  const current = useRef<Project[]>([]);
  const currentSettings = useRef<Settings>(DEFAULT_SETTINGS);
  // Edits that haven't reached storage, and a counter that spots edits made during a reload.
  const unsaved = useRef(new Set<string>());
  const revision = useRef(0);

  const show = useCallback((next: Project[]) => {
    revision.current++;
    current.current = next;
    setProjects(next);
  }, []);

  const applySettings = useCallback((next: Settings) => {
    currentSettings.current = next;
    setSettings(next);
    document.documentElement.setAttribute("data-theme", next.theme);
    // Read by the inline script in layout.tsx to avoid a flash of the wrong theme.
    localStorage.setItem("theme", next.theme);
  }, []);

  const activate = useCallback(
    (next: Store, loaded: LoadResult, folder: string | null) => {
      store.current = next;
      lockedHandle.current = null;
      show(loaded.projects);
      if (loaded.settings) applySettings(loaded.settings);
      setWarnings(loaded.warnings);
      setFolderName(folder);
      setStatus("ready");
    },
    [applySettings, show]
  );

  const setPrevious = useCallback((handle: FileSystemDirectoryHandle | null) => {
    previousHandle.current = handle;
    setPreviousFolder(handle?.name ?? null);
  }, []);

  const openBrowser = useCallback(async () => {
    const browser = new BrowserStore();
    try {
      activate(browser, await browser.load(), null);
    } catch (cause) {
      activate(browser, {projects: [], settings: null, warnings: []}, null);
      setError(`Couldn't read the projects saved in this browser. ${message(cause)}`);
    }
  }, [activate]);

  /** Opens a folder, moving in any projects that only exist in this browser. */
  const openFolder = useCallback(
    async (handle: FileSystemDirectoryHandle, syncing = false) => {
      const before = revision.current;
      const folder = new FolderStore(handle);
      const browser = new BrowserStore();
      const loaded = await folder.load();
      const local = await browser.load();

      const merged = new Map(loaded.projects.map((project) => [project.id, project]));
      for (const project of local.projects) {
        const existing = merged.get(project.id);
        if (existing && existing.updatedAt >= project.updatedAt) continue;
        await folder.saveProject(project);
        merged.set(project.id, project);
      }
      if (!loaded.settings) await folder.saveSettings(currentSettings.current);
      await rememberedFolder.set(handle);
      await previousFolderSlot.clear();
      setPrevious(null);
      // Only once every project is safely in the folder.
      if (local.projects.length) browser.clearProjects();

      // An edit made during a sync is newer than what was just read, so read again.
      if (syncing && revision.current !== before) return openFolder(handle, true);
      activate(folder, {...loaded, projects: [...merged.values()]}, handle.name);
    },
    [activate, setPrevious]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = typeof window.showDirectoryPicker === "function";
      setFolderSupported(supported);
      setBlockedByBrave(!supported && "brave" in navigator);
      const handle = supported ? await rememberedFolder.get().catch(() => undefined) : undefined;
      const previous = supported && !handle ? await previousFolderSlot.get().catch(() => undefined) : undefined;
      if (cancelled) return;
      setPrevious(previous ?? null);
      if (!handle) return openBrowser();

      const lock = () => {
        lockedHandle.current = handle;
        setFolderName(handle.name);
        setStatus("locked");
      };
      if ((await handle.queryPermission({mode: "readwrite"})) !== "granted") return lock();
      try {
        await openFolder(handle);
      } catch (cause) {
        lock();
        setError(`Couldn't open "${handle.name}". ${message(cause)}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [openBrowser, openFolder, setPrevious]);

  // Pick up changes made in another tab, or by Dropbox and similar, when the user comes back.
  useEffect(() => {
    const refresh = async () => {
      const active = store.current;
      if (document.visibilityState !== "visible" || !active || unsaved.current.size) return;
      const before = revision.current;
      try {
        const loaded = await active.load();
        if (store.current !== active || revision.current !== before || unsaved.current.size) return;
        show(loaded.projects);
        setWarnings(loaded.warnings);
      } catch (cause) {
        setError(`Couldn't refresh your projects. ${message(cause)}`);
      }
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [show]);

  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);

  const persist = useCallback(async (project: Project) => {
    unsaved.current.add(project.id);
    setHasUnsaved(true);
    try {
      await store.current!.saveProject(project);
      // A newer edit may have been made while this one was saving.
      if (current.current.find((item) => item.id === project.id) === project) unsaved.current.delete(project.id);
      if (!unsaved.current.size) setError(null);
    } catch (cause) {
      setError(`Your latest changes aren't saved. ${message(cause)}`);
    }
    setHasUnsaved(unsaved.current.size > 0);
  }, []);

  const value = useMemo<StoreValue>(() => {
    const assertSaved = () => {
      if (unsaved.current.size) throw new Error("Some changes aren't saved yet. Save them first.");
    };

    return {
      status,
      projects,
      settings,
      folderName,
      previousFolder,
      folderSupported,
      blockedByBrave,
      error,
      warnings,
      hasUnsaved,

      createProject(name) {
        const now = new Date().toISOString();
        const project: Project = {id: crypto.randomUUID(), name, createdAt: now, updatedAt: now, cards: []};
        show([...current.current, project]);
        void persist(project);
        return project;
      },

      updateProject(id, change) {
        const existing = current.current.find((project) => project.id === id);
        if (!existing) return;
        const next = {...change(existing), updatedAt: new Date().toISOString()};
        show(current.current.map((project) => (project.id === id ? next : project)));
        void persist(next);
      },

      async deleteProject(id) {
        try {
          await store.current!.deleteProject(id);
          unsaved.current.delete(id);
          setHasUnsaved(unsaved.current.size > 0);
          show(current.current.filter((project) => project.id !== id));
        } catch (cause) {
          setError(`Couldn't delete the project. ${message(cause)}`);
        }
      },

      updateSettings(change) {
        const next = {...currentSettings.current, ...change};
        applySettings(next);
        store.current?.saveSettings(next).catch((cause) => setError(`Couldn't save your settings. ${message(cause)}`));
      },

      async chooseFolder() {
        try {
          assertSaved();
          const handle = await window.showDirectoryPicker!({id: "quizdrawer", mode: "readwrite"});
          await openFolder(handle);
          setError(null);
          return true;
        } catch (cause) {
          if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(`Couldn't use that folder. ${message(cause)}`);
          return false;
        }
      },

      async reopenFolder() {
        const handle = previousHandle.current;
        if (!handle) return;
        try {
          assertSaved();
          if ((await handle.requestPermission({mode: "readwrite"})) !== "granted") return;
          await openFolder(handle);
          setError(null);
        } catch (cause) {
          setError(`Couldn't open "${handle.name}". ${message(cause)}`);
        }
      },

      /** Saves anything outstanding, brings in projects left in the browser, and rereads the folder. */
      async syncFolder() {
        const active = store.current;
        if (!(active instanceof FolderStore)) return false;
        try {
          for (const project of current.current.filter((item) => unsaved.current.has(item.id))) await persist(project);
          if (unsaved.current.size) return false;
          await openFolder(active.handle, true);
          setError(null);
          return true;
        } catch (cause) {
          setError(`Couldn't sync with "${active.handle.name}". ${message(cause)}`);
          return false;
        }
      },

      async reconnectFolder() {
        const handle = lockedHandle.current;
        if (!handle) return;
        try {
          if ((await handle.requestPermission({mode: "readwrite"})) !== "granted") return;
          await openFolder(handle);
          setError(null);
        } catch (cause) {
          setError(`Couldn't open "${handle.name}". ${message(cause)}`);
        }
      },

      async disconnectFolder() {
        try {
          assertSaved();
          // Keep a copy in the browser so nothing disappears. The folder's files are left alone.
          const browser = new BrowserStore();
          if (store.current instanceof FolderStore) {
            for (const project of current.current) await browser.saveProject(project);
            await browser.saveSettings(currentSettings.current);
          }
          const leaving = store.current instanceof FolderStore ? store.current.handle : lockedHandle.current;
          if (leaving) {
            await previousFolderSlot.set(leaving);
            setPrevious(leaving);
          }
          await rememberedFolder.clear();
          setError(null);
          await openBrowser();
        } catch (cause) {
          setError(`Couldn't disconnect the folder. ${message(cause)}`);
        }
      },

      async retrySave() {
        for (const project of current.current.filter((item) => unsaved.current.has(item.id))) await persist(project);
      },

      async importProjects(json) {
        const data = JSON.parse(json);
        const list: unknown[] = Array.isArray(data?.projects) ? data.projects : [data];
        const incoming = list.map(parseProject).filter((project) => project !== null);
        if (!incoming.length) throw new Error("That file doesn't contain any Quiz Drawer projects.");

        let added = 0;
        for (const project of incoming) {
          const existing = current.current.find((item) => item.id === project.id);
          if (existing && existing.updatedAt >= project.updatedAt) continue;
          show(existing ? current.current.map((item) => (item.id === project.id ? project : item)) : [...current.current, project]);
          await persist(project);
          added++;
        }
        return {added, skipped: list.length - added};
      },
    };
  }, [status, projects, settings, folderName, previousFolder, folderSupported, blockedByBrave, error, warnings, hasUnsaved, show, persist, applySettings, openFolder, openBrowser, setPrevious]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
