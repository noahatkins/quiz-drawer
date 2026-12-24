import {mergeProjects, same} from "./merge";
import {DEFAULT_SETTINGS, fileNameFor, parseProject, parseSettings, type Project, type Settings} from "./types";

export interface LoadResult {
  projects: Project[];
  /** null when nothing has been saved yet. */
  settings: Settings | null;
  warnings: string[];
}

export interface Store {
  load(): Promise<LoadResult>;
  /**
   * Saves an edit that started from `base`, keeping changes made elsewhere since then.
   * Resolves to what was actually saved.
   */
  saveProject(project: Project, base?: Project): Promise<Project>;
  deleteProject(id: string): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
}

const PROJECTS_KEY = "quizdrawer.projects";
const SETTINGS_KEY = "quizdrawer.settings";
const FOLDER_COPY_KEY = "quizdrawer.folderCopy";

/** Moves data saved under the app's old name, Quiz Cache. */
function adoptOldKeys() {
  for (const [key, old] of [
    [PROJECTS_KEY, "quizcache.projects"],
    [SETTINGS_KEY, "quizcache.settings"],
  ]) {
    const value = localStorage.getItem(old);
    if (value === null) continue;
    if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    localStorage.removeItem(old);
  }
}

/** Keeps everything in this browser. Used when no folder is connected. */
export class BrowserStore implements Store {
  constructor() {
    adoptOldKeys();
  }

  private read(): Project[] {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (raw === null) return this.migrate();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("The projects saved in this browser couldn't be read.");
    return parsed.map(parseProject).filter((project) => project !== null);
  }

  private write(projects: Project[]) {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  }

  /** Turns sets from the first version of the app into projects. The old data is left in place. */
  private migrate(): Project[] {
    const decks = JSON.parse(localStorage.getItem("flashcardDecks") || "[]");
    const now = new Date().toISOString();
    const projects = (Array.isArray(decks) ? decks : [])
      .map((deck) => parseProject({id: deck?.id, name: deck?.name, cards: deck?.flashcards, createdAt: now, updatedAt: now}))
      .filter((project) => project !== null);
    this.write(projects);
    return projects;
  }

  async load(): Promise<LoadResult> {
    const projects = this.read();
    const saved = localStorage.getItem(SETTINGS_KEY);
    const settings = saved ? parseSettings(JSON.parse(saved)) : parseSettings({theme: localStorage.getItem("theme")});
    return {projects, settings, warnings: []};
  }

  async saveProject(project: Project, base?: Project) {
    const projects = this.read();
    const index = projects.findIndex((existing) => existing.id === project.id);
    const saved = index === -1 ? project : mergeProjects(base, project, projects[index]);
    if (index === -1) projects.push(saved);
    else projects[index] = saved;
    this.write(projects);
    return saved;
  }

  async deleteProject(id: string) {
    this.write(this.read().filter((project) => project.id !== id));
  }

  async saveSettings(settings: Settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  clearProjects() {
    this.write([]);
    localStorage.removeItem(FOLDER_COPY_KEY);
  }

  /** Takes over a folder's projects, noting how they were so later edits can be merged back. */
  copyFromFolder(projects: Project[]) {
    this.write(projects);
    localStorage.setItem(FOLDER_COPY_KEY, JSON.stringify(projects));
  }

  folderCopy(): Project[] {
    const parsed = JSON.parse(localStorage.getItem(FOLDER_COPY_KEY) || "[]");
    return (Array.isArray(parsed) ? parsed : []).map(parseProject).filter((project) => project !== null);
  }
}

const SETTINGS_FILE = "quizdrawer.json";
const OLD_SETTINGS_FILE = "quizcache.json";
const PROJECTS_DIR = "projects";

const isNotFound = (error: unknown) => error instanceof DOMException && error.name === "NotFoundError";

/**
 * Keeps everything as readable JSON in a folder the user picked:
 *   quizdrawer.json         settings
 *   projects/<name>-<id>.json   one file per project
 */
export class FolderStore implements Store {
  private files = new Map<string, string>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(readonly handle: FileSystemDirectoryHandle) {}

  /** Runs one operation at a time so writes to the same file can't overlap. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }

  private projectsDir() {
    return this.handle.getDirectoryHandle(PROJECTS_DIR, {create: true});
  }

  /** Returns false, leaving the file alone, if it changed after `lastModified`. */
  private async writeJson(dir: FileSystemDirectoryHandle, name: string, data: unknown, lastModified?: number) {
    const file = await dir.getFileHandle(name, {create: true});
    // Changes land in a temporary file and replace the original on close().
    const writable = await file.createWritable();
    try {
      await writable.write(JSON.stringify(data, null, 2) + "\n");
      if (lastModified !== undefined && (await file.getFile()).lastModified !== lastModified) {
        await writable.abort();
        return false;
      }
      await writable.close();
      return true;
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
  }

  load() {
    return this.enqueue(async (): Promise<LoadResult> => {
      const warnings: string[] = [];
      const found = new Map<string, {project: Project; file: string}>();

      for await (const [name, entry] of (await this.projectsDir()).entries()) {
        if (entry.kind !== "file" || !name.toLowerCase().endsWith(".json")) continue;
        let project: Project | null = null;
        try {
          project = parseProject(JSON.parse(await (await (entry as FileSystemFileHandle).getFile()).text()));
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
        }
        if (!project) {
          warnings.push(`Skipped ${PROJECTS_DIR}/${name} because it isn't a valid project file.`);
          continue;
        }
        const existing = found.get(project.id);
        if (existing) warnings.push(`${existing.file} and ${name} are copies of the same project. Showing the newer one.`);
        if (!existing || project.updatedAt > existing.project.updatedAt) found.set(project.id, {project, file: name});
      }

      let settings: Settings | null = null;
      try {
        const entry = await this.handle.getFileHandle(SETTINGS_FILE).catch((error) => {
          if (!isNotFound(error)) throw error;
          return this.handle.getFileHandle(OLD_SETTINGS_FILE);
        });
        const file = await entry.getFile();
        settings = parseSettings(JSON.parse(await file.text()));
      } catch (error) {
        if (error instanceof SyntaxError) {
          warnings.push(`${SETTINGS_FILE} couldn't be read, so default settings are in use.`);
          settings = DEFAULT_SETTINGS;
        } else if (!isNotFound(error)) throw error;
      }

      this.files = new Map([...found].map(([id, {file}]) => [id, file]));
      return {projects: [...found.values()].map(({project}) => project), settings, warnings};
    });
  }

  private async readProject(dir: FileSystemDirectoryHandle, name: string) {
    let file: File;
    try {
      file = await (await dir.getFileHandle(name)).getFile();
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
    let project: Project | null = null;
    try {
      project = parseProject(JSON.parse(await file.text()));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    if (!project) throw new Error(`${PROJECTS_DIR}/${name} was changed outside the app and isn't a valid project file. Fix or remove it, then try again.`);
    return {project, lastModified: file.lastModified};
  }

  saveProject(project: Project, base?: Project) {
    return this.enqueue(async () => {
      // Keep the original file name after a rename so sync tools see an edit, not a new file.
      const name = this.files.get(project.id) ?? fileNameFor(project);
      const dir = await this.projectsDir();
      for (let attempt = 0; attempt < 5; attempt++) {
        const onDisk = await this.readProject(dir, name);
        const next = onDisk ? mergeProjects(base, project, onDisk.project) : project;
        if ((onDisk && same(next, onDisk.project)) || (await this.writeJson(dir, name, next, onDisk?.lastModified))) {
          this.files.set(project.id, name);
          return next;
        }
      }
      throw new Error(`${PROJECTS_DIR}/${name} keeps changing. Try again in a moment.`);
    });
  }

  deleteProject(id: string) {
    return this.enqueue(async () => {
      const name = this.files.get(id);
      if (!name) return;
      try {
        await (await this.projectsDir()).removeEntry(name);
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
      this.files.delete(id);
    });
  }

  saveSettings(settings: Settings) {
    return this.enqueue(async () => {
      await this.writeJson(this.handle, SETTINGS_FILE, settings);
      await this.handle.removeEntry(OLD_SETTINGS_FILE).catch(() => {});
    });
  }
}

// Folder handles can't go in localStorage, so the chosen folder is remembered in IndexedDB.
function handleDb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>, name = "quizdrawer"): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("handles");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("handles", mode);
      const request = run(tx.objectStore("handles"));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

/** Folders remembered under the app's old name, so nobody has to pick theirs again. */
let adopted: Promise<void> | undefined;
async function adoptOldHandles() {
  const databases = await indexedDB.databases();
  if (!databases.some((database) => database.name === "quizcache")) return;
  for (const key of ["folder", "previous"]) {
    const handle = await handleDb("readonly", (store) => store.get(key), "quizcache");
    if (handle && !(await handleDb("readonly", (store) => store.get(key)))) await handleDb("readwrite", (store) => store.put(handle, key));
  }
  indexedDB.deleteDatabase("quizcache");
}

const slot = (key: string) => ({
  get: async () => {
    await (adopted ??= adoptOldHandles().catch(() => {}));
    return handleDb<FileSystemDirectoryHandle | undefined>("readonly", (store) => store.get(key));
  },
  set: (handle: FileSystemDirectoryHandle) => handleDb("readwrite", (store) => store.put(handle, key)),
  clear: () => handleDb("readwrite", (store) => store.delete(key)),
});

/** The folder in use, reopened on the next visit. */
export const rememberedFolder = slot("folder");
/** The folder the user last stopped using, offered as a one-click way back. */
export const previousFolderSlot = slot("previous");
