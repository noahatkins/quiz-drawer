export interface Card {
  id: string;
  question: string;
  answer: string;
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
  cardCount: number;
}

export const DEFAULT_SETTINGS: Settings = {theme: "light", cardCount: 5};
export const MAX_CARDS = 20;
// Vercel rejects request bodies over 4.5 MB, so stay safely under it.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Validates data read from disk or an import. Returns null if it isn't a project. */
export function parseProject(value: unknown): Project | null {
  if (!isObject(value) || typeof value.id !== "string" || !value.id || typeof value.name !== "string" || !Array.isArray(value.cards)) return null;

  const cards: Card[] = [];
  for (const card of value.cards) {
    if (!isObject(card) || typeof card.question !== "string" || typeof card.answer !== "string") return null;
    cards.push({id: typeof card.id === "string" && card.id ? card.id : crypto.randomUUID(), question: card.question, answer: card.answer});
  }

  const date = (input: unknown) => (typeof input === "string" && !Number.isNaN(Date.parse(input)) ? new Date(input).toISOString() : new Date(0).toISOString());
  return {id: value.id, name: value.name, createdAt: date(value.createdAt), updatedAt: date(value.updatedAt), cards};
}

export function parseSettings(value: unknown): Settings {
  if (!isObject(value)) return DEFAULT_SETTINGS;
  const count = Number(value.cardCount);
  return {
    theme: value.theme === "dark" ? "dark" : "light",
    cardCount: Number.isInteger(count) && count >= 1 && count <= MAX_CARDS ? count : DEFAULT_SETTINGS.cardCount,
  };
}
