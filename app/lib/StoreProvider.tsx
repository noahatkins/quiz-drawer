"use client";
import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from "react";
import {mergeProjects, same} from "./merge";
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
  /** The last look at the folder failed, so what's on screen may be out of date. */
  outOfSync: boolean;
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

/** How often to look for changes made by an AI tool or a sync service while the app is on screen. */
const REFRESH_MS = 3000;
const REFRESH_FAILED = "Couldn't refresh your projects.";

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
  const [outOfSync, setOutOfSync] = useState(false);

  const store = useRef<Store | null>(null);
  const lockedHandle = useRef<FileSystemDirectoryHandle | null>(null);
  const previousHandle = useRef<FileSystemDirectoryHandle | null>(null);
  const current = useRef<Project[]>([]);
  const currentSettings = useRef<Settings>(DEFAULT_SETTINGS);
  // Edits that haven't reached storage, and a counter that spots edits made during a reload.
  const unsaved = useRef(new Set<string>());
  const revision = useRef(0);
  // Each project as it was last read from or written to storage: the starting point of the user's edits.
  const saved = useRef(new Map<string, Project>());
  // Saves and deletes run one at a time, so each starts from the result of the one before.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const show = useCallback((next: Project[]) => {
    revision.current++;
    current.current = next;
    setProjects(next);
  }, []);

  const showLoaded = useCallback(
    (loaded: Project[]) => {
      saved.current = new Map(loaded.map((project) => [project.id, project]));
      if (!same(loaded, current.current)) show(loaded);
    },
    [show]
  );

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
      showLoaded(loaded.projects);
      if (loaded.settings) applySettings(loaded.settings);
      setWarnings(loaded.warnings);
      setFolderName(folder);
      setOutOfSync(false);
      setStatus("ready");
    },
    [applySettings, showLoaded]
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
      const copies = new Map(browser.folderCopy().map((project) => [project.id, project]));
      for (const project of local.projects) merged.set(project.id, await folder.saveProject(project, copies.get(project.id)));
      if (!loaded.settings) await folder.saveSettings(currentSettings.current);
      await rememberedFolder.set(handle);
      await previousFolderSlot.clear();
      setPrevious(null);
      // Only once every project is safely in the folder.
      if (local.projects.length) browser.clearProjects();

      // An edit made during a sync is newer than what was just read, so read again.
      if (syncing && revision.current !== before) {
        await queue.current;
        if (unsaved.current.size) throw new Error("Some changes aren't saved yet.");
        return openFolder(handle, true);
      }
      activate(folder, {...loaded, projects: [...merged.values()]}, handle.name);
    },
    [activate, setPrevious]
  );

  useEffect(() => {
    let cancelled = false;
    // Left by versions that generated cards with the user's own OpenAI key.
    localStorage.removeItem("openai_api_key");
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

  // Pick up changes made in another tab, by an AI tool, or by Dropbox and similar.
  useEffect(() => {
    let loading = false;
    const refresh = async (quiet: boolean) => {
      const active = store.current;
      if (loading || document.visibilityState !== "visible" || !active || unsaved.current.size) return;
      const before = revision.current;
      loading = true;
      try {
        const loaded = await active.load();
        if (store.current === active) {
          setOutOfSync(false);
          setError((shown) => (shown?.startsWith(REFRESH_FAILED) ? null : shown));
        }
        if (store.current !== active || revision.current !== before || unsaved.current.size) return;
        showLoaded(loaded.projects);
        setWarnings((shown) => (same(shown, loaded.warnings) ? shown : loaded.warnings));
      } catch (cause) {
        if (store.current === active) setOutOfSync(true);
        if (!quiet) setError(`${REFRESH_FAILED} ${message(cause)}`);
      } finally {
        loading = false;
      }
    };
    const onFocus = () => void refresh(false);
    window.addEventListener("focus", onFocus);
    const timer = setInterval(() => store.current instanceof FolderStore && void refresh(true), REFRESH_MS);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(timer);
    };
  }, [showLoaded]);

  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);

  const enqueue = useCallback((task: () => Promise<void>) => {
    const result = queue.current.then(task);
    queue.current = result.catch(() => {});
    return result;
  }, []);

  /** Saves the latest version of a project, then shows it with any changes found in storage. */
  const persist = useCallback(
    (id: string) => {
      unsaved.current.add(id);
      setHasUnsaved(true);
      return enqueue(async () => {
        const find = () => current.current.find((project) => project.id === id);
        const project = find();
        if (!project) unsaved.current.delete(id);
        // An earlier save may already have covered this edit.
        if (project && unsaved.current.has(id)) {
          try {
            const result = await store.current!.saveProject(project, saved.current.get(id));
            saved.current.set(id, result);
            const latest = find();
            // An edit made while saving goes on top of the result, and has its own save queued.
            if (latest === project || !latest) unsaved.current.delete(id);
            const next = latest && mergeProjects(project, latest, result);
            if (next && !same(next, latest)) show(current.current.map((item) => (item.id === id ? next : item)));
            if (!unsaved.current.size) setError(null);
          } catch (cause) {
            setError(`Your latest changes aren't saved. ${message(cause)}`);
          }
        }
        setHasUnsaved(unsaved.current.size > 0);
      });
    },
    [enqueue, show]
  );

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
      outOfSync,

      createProject(name) {
        const now = new Date().toISOString();
        const project: Project = {id: crypto.randomUUID(), name, createdAt: now, updatedAt: now, cards: []};
        show([...current.current, project]);
        void persist(project.id);
        return project;
      },

      updateProject(id, change) {
        const existing = current.current.find((project) => project.id === id);
        if (!existing) return;
        const next = {...change(existing), updatedAt: new Date().toISOString()};
        show(current.current.map((project) => (project.id === id ? next : project)));
        void persist(id);
      },

      async deleteProject(id) {
        try {
          await enqueue(async () => {
            await store.current!.deleteProject(id);
            unsaved.current.delete(id);
            saved.current.delete(id);
            setHasUnsaved(unsaved.current.size > 0);
            show(current.current.filter((project) => project.id !== id));
          });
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
          for (const project of current.current.filter((item) => unsaved.current.has(item.id))) await persist(project.id);
          if (unsaved.current.size) return false;
          await openFolder(active.handle, true);
          setError(null);
          return true;
        } catch (cause) {
          setError(`${REFRESH_FAILED} ${message(cause)}`);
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
            browser.copyFromFolder(current.current);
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
        for (const project of current.current.filter((item) => unsaved.current.has(item.id))) await persist(project.id);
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
          await persist(project.id);
          added++;
        }
        return {added, skipped: list.length - added};
      },
    };
  }, [status, projects, settings, folderName, previousFolder, folderSupported, blockedByBrave, error, warnings, hasUnsaved, outOfSync, show, enqueue, persist, applySettings, openFolder, openBrowser, setPrevious]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
