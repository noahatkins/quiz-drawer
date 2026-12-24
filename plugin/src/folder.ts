import {randomUUID} from "node:crypto";
import {mkdir, readdir, readFile, rename, rm, stat, writeFile} from "node:fs/promises";
import {homedir} from "node:os";
import {isAbsolute, join, resolve} from "node:path";
import {same} from "../../app/lib/merge";
import {fileNameFor, parseProject, type Project} from "../../app/lib/types";

// Outside any one AI tool's settings, so Claude, Codex and Antigravity all use the same folder.
const configFile = () => join(homedir(), ".quizdrawer", "config.json");

const isCode = (error: unknown, code: string) => error instanceof Error && "code" in error && error.code === code;

async function writeAtomic(path: string, data: unknown, beforeReplace?: () => Promise<boolean>) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(data, null, 2) + "\n");
    if (beforeReplace && !(await beforeReplace())) return false;
    await rename(temporary, path);
    return true;
  } finally {
    await rm(temporary, {force: true});
  }
}

export async function currentFolder(): Promise<string | null> {
  let text: string;
  try {
    text = await readFile(configFile(), "utf8");
  } catch (error) {
    if (isCode(error, "ENOENT")) return null;
    throw error;
  }
  const folder: unknown = JSON.parse(text)?.folder;
  return typeof folder === "string" && folder ? folder : null;
}

export async function setFolder(input: string) {
  const path = input.replace(/^~(?=$|[\\/])/, () => homedir());
  if (!isAbsolute(path)) throw new Error("Give the full path to the folder.");
  const folder = resolve(path);
  await mkdir(join(folder, "projects"), {recursive: true});
  await mkdir(join(homedir(), ".quizdrawer"), {recursive: true});
  await writeAtomic(configFile(), {folder});
  return folder;
}

async function projectsDir() {
  const folder = await currentFolder();
  if (!folder) throw new Error("No Quiz Drawer folder is set up yet. Ask the user which folder to use (suggest the one they picked in the web app, or a new one such as ~/Quiz Drawer), then call the folder tool with its path.");
  try {
    await stat(folder);
  } catch (error) {
    if (isCode(error, "ENOENT")) throw new Error(`The Quiz Drawer folder ${folder} is missing. Ask the user whether it was moved, then call the folder tool with the right path.`);
    throw error;
  }
  const dir = join(folder, "projects");
  await mkdir(dir, {recursive: true});
  return dir;
}

interface Entry {
  project: Project;
  path: string;
  modified: number;
}

async function readEntry(path: string): Promise<Entry | null> {
  try {
    // Taken before reading, so a change made in between is noticed when saving.
    const modified = (await stat(path)).mtimeMs;
    const project = parseProject(JSON.parse(await readFile(path, "utf8")));
    return project && {project, path, modified};
  } catch (error) {
    if (error instanceof SyntaxError || isCode(error, "ENOENT")) return null;
    throw error;
  }
}

async function readAll() {
  const dir = await projectsDir();
  const found = new Map<string, Entry>();
  const skipped: string[] = [];
  for (const file of await readdir(dir, {withFileTypes: true})) {
    if (!file.isFile() || !file.name.toLowerCase().endsWith(".json")) continue;
    const entry = await readEntry(join(dir, file.name));
    if (!entry) {
      skipped.push(file.name);
      continue;
    }
    const existing = found.get(entry.project.id);
    if (!existing || entry.project.updatedAt > existing.project.updatedAt) found.set(entry.project.id, entry);
  }
  return {entries: [...found.values()], skipped};
}

export async function listProjects() {
  const {entries, skipped} = await readAll();
  return {projects: entries.map(({project}) => project), skipped};
}

async function find(reference: string): Promise<Entry> {
  const {entries} = await readAll();
  const byId = entries.find(({project}) => project.id === reference);
  if (byId) return byId;
  const name = reference.trim().toLowerCase();
  const matches = entries.filter(({project}) => project.name.trim().toLowerCase() === name);
  if (matches.length === 1) return matches[0];
  if (matches.length) throw new Error(`${matches.length} projects are called "${reference}". Use an id: ${matches.map(({project}) => project.id).join(", ")}`);
  throw new Error(`There's no project called "${reference}". Projects: ${entries.map(({project}) => project.name).join(", ") || "none yet"}`);
}

export const getProject = async (reference: string) => (await find(reference)).project;

export async function createProject(name: string, cards: Project["cards"]): Promise<Project> {
  const now = new Date().toISOString();
  const project: Project = {id: randomUUID(), name, createdAt: now, updatedAt: now, cards};
  await writeAtomic(join(await projectsDir(), fileNameFor(project)), project);
  return project;
}

let queue: Promise<unknown> = Promise.resolve();

/** Applies a change to the newest version of a project. AI tools send calls in parallel, so changes take turns. */
export function changeProject(reference: string, change: (project: Project) => Project): Promise<Project> {
  const result = queue.then(() => applyChange(reference, change));
  queue = result.catch(() => {});
  return result;
}

/** Starts over if another program changes the file meanwhile. */
async function applyChange(reference: string, change: (project: Project) => Project): Promise<Project> {
  let entry = await find(reference);
  for (let attempt = 0; attempt < 5; attempt++) {
    const {project, path, modified} = entry;
    const changed = change(project);
    if (same(changed, project)) return project;
    const next = {...changed, updatedAt: new Date().toISOString()};
    const unchanged = async () => (await stat(path).catch(() => null))?.mtimeMs === modified;
    try {
      if (await writeAtomic(path, next, unchanged)) return next;
    } catch (error) {
      // Windows refuses to replace a file while another program has it open.
      if (!isCode(error, "EPERM") && !isCode(error, "EBUSY") && !isCode(error, "EACCES")) throw error;
    }
    await new Promise((done) => setTimeout(done, 50 * (attempt + 1)));
    entry = await find(project.id);
  }
  throw new Error("The project's file is in use by another program. Try again in a moment.");
}
