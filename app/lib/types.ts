/** One attempt at a card. */
export interface Review {
  at: string;
  correct: boolean;
}

export interface Card {
  id: string;
  question: string;
  answer: string;
  /** Oldest first. Missing until the card has been studied. */
  reviews?: Review[];
}

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  cards: Card[];
}

export interface Settings {
  theme: "light" | "dark";
}

export const DEFAULT_SETTINGS: Settings = {theme: "light"};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Gives a card written without an id the same one on every read, so edits can be matched up. */
function stableId(text: string) {
  let hash = 0xcbf29ce484222325n;
  for (const char of text) hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0)!)) * 0x100000001b3n);
  return `card-${hash.toString(16).padStart(16, "0")}`;
}

const isoDate = (input: unknown) => (typeof input === "string" && !Number.isNaN(Date.parse(input)) ? new Date(input).toISOString() : null);

function parseReviews(value: unknown): Review[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((review) => {
    const at = isObject(review) ? isoDate(review.at) : null;
    return at && typeof review.correct === "boolean" ? [{...review, at, correct: review.correct}] : [];
  });
}

/**
 * Validates data read from disk or an import. Returns null if it isn't a project.
 * Fields this version doesn't know are kept, so it can't erase what a newer one wrote.
 */
export function parseProject(value: unknown): Project | null {
  if (!isObject(value) || typeof value.id !== "string" || !value.id || typeof value.name !== "string" || !Array.isArray(value.cards)) return null;

  const cards: Card[] = [];
  const used = new Set<string>();
  for (const item of value.cards) {
    if (!isObject(item) || typeof item.question !== "string" || typeof item.answer !== "string") return null;
    const {reviews: savedReviews, ...rest} = item;
    const wanted = typeof item.id === "string" && item.id ? item.id : stableId(`${item.question}\n${item.answer}`);
    let id = wanted;
    for (let copy = 2; used.has(id); copy++) id = `${wanted}-${copy}`;
    used.add(id);
    const reviews = parseReviews(savedReviews);
    cards.push({...rest, id, question: item.question, answer: item.answer, ...(reviews.length ? {reviews} : {})});
  }

  const epoch = new Date(0).toISOString();
  return {...value, id: value.id, name: value.name, createdAt: isoDate(value.createdAt) ?? epoch, updatedAt: isoDate(value.updatedAt) ?? epoch, cards};
}

/** The file a new project is saved in. It keeps this name even if the project is renamed. */
export function fileNameFor(project: Project) {
  const slug = project.name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const id = project.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12);
  return `${slug || "project"}-${id}.json`;
}

export function parseSettings(value: unknown): Settings {
  if (!isObject(value)) return DEFAULT_SETTINGS;
  return {theme: value.theme === "dark" ? "dark" : "light"};
}
