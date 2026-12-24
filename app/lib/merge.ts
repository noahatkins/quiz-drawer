import type {Card, Project, Review} from "./types";

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Enough history to judge a card, without letting files grow forever. */
export const MAX_REVIEWS = 100;

const byId = (cards: Card[]) => new Map(cards.map((card) => [card.id, card]));
const textChanged = (card: Card, base: Card) => card.question !== base.question || card.answer !== base.answer;

function mergeReviews(mine: Review[] = [], theirs: Review[] = []): Review[] {
  const all = new Map([...theirs, ...mine].map((review) => [`${review.at} ${review.correct}`, review]));
  return [...all.values()].sort((a, b) => a.at.localeCompare(b.at)).slice(-MAX_REVIEWS);
}

/** Takes each field from whichever side changed it. If both did, mine wins. */
function mergeFields<T extends object>(base: T, mine: T, theirs: T): T {
  const result = {...theirs} as Record<string, unknown>;
  const [before, ours] = [base, mine] as Record<string, unknown>[];
  for (const key of new Set([...Object.keys(before), ...Object.keys(ours)])) {
    if (same(ours[key], before[key])) continue;
    if (key in ours) result[key] = ours[key];
    else delete result[key];
  }
  return result as T;
}

function mergeCard(base: Card, mine: Card, theirs: Card): Card {
  const card = mergeFields(base, mine, theirs);
  const reviews = mergeReviews(mine.reviews, theirs.reviews);
  return reviews.length ? {...card, reviews} : card;
}

/**
 * Combines two edits of the same project. The web app and AI tools write the same files,
 * so either one may have changed a file since the other last read it.
 *
 * `base` is the version both edits started from. Without it, nothing counts as deleted.
 * A card deleted on one side and rewritten on the other is kept.
 */
export function mergeProjects(base: Project | undefined, mine: Project, theirs: Project): Project {
  if (same(mine, theirs)) return theirs;
  if (base && same(base, theirs)) return mine;
  if (base && same(base, mine)) return theirs;

  const mineIsNewer = mine.updatedAt >= theirs.updatedAt;
  const baseCards = byId(base?.cards ?? []);
  const myCards = byId(mine.cards);
  const theirCards = byId(theirs.cards);
  const cards: Card[] = [];

  for (const card of theirs.cards) {
    const own = myCards.get(card.id);
    const before = baseCards.get(card.id);
    if (own) cards.push(mergeCard(before ?? (mineIsNewer ? card : own), own, card));
    else if (!before || textChanged(card, before)) cards.push(card);
  }
  for (const card of mine.cards) {
    if (theirCards.has(card.id)) continue;
    const before = baseCards.get(card.id);
    if (!before || textChanged(card, before)) cards.push(card);
  }

  return {
    ...mergeFields(base ?? (mineIsNewer ? theirs : mine), mine, theirs),
    updatedAt: mineIsNewer ? mine.updatedAt : theirs.updatedAt,
    cards,
  };
}
