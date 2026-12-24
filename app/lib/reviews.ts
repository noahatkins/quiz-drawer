import {MAX_REVIEWS} from "./merge";
import type {Card, Project} from "./types";

export type CardStatus = "new" | "weak" | "known";

/** Weak: missed last time, or right less than 70% of the last five times. */
export function cardStatus(card: Card): CardStatus {
  const recent = (card.reviews ?? []).slice(-5);
  if (!recent.length) return "new";
  const right = recent.filter((review) => review.correct).length;
  return !recent[recent.length - 1].correct || right / recent.length < 0.7 ? "weak" : "known";
}

const RANK: Record<CardStatus, number> = {weak: 0, new: 1, known: 2};

/** Weak cards first, then new ones, then the ones not seen for longest. */
export function practiceOrder(cards: Card[]): Card[] {
  const lastSeen = (card: Card) => card.reviews?.at(-1)?.at ?? "";
  return [...cards].sort((a, b) => RANK[cardStatus(a)] - RANK[cardStatus(b)] || lastSeen(a).localeCompare(lastSeen(b)));
}

export function addReviews(project: Project, results: Map<string, boolean>, at = new Date().toISOString()): Project {
  return {
    ...project,
    cards: project.cards.map((card) => {
      const correct = results.get(card.id);
      return correct === undefined ? card : {...card, reviews: [...(card.reviews ?? []), {at, correct}].slice(-MAX_REVIEWS)};
    }),
  };
}
