import assert from "node:assert/strict";
import {test} from "node:test";
import {mergeProjects} from "../app/lib/merge";
import {addReviews, cardStatus, practiceOrder} from "../app/lib/reviews";
import {parseProject, type Card, type Project} from "../app/lib/types";

const card = (id: string, answer = "a", reviews?: Card["reviews"]): Card => ({id, question: `q ${id}`, answer, ...(reviews ? {reviews} : {})});
const project = (cards: Card[], minute = 0, name = "Biology"): Project => ({
  id: "p",
  name,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: `2026-01-01T00:0${minute}:00.000Z`,
  cards,
});
const ids = (result: Project) => result.cards.map(({id}) => id);

test("keeps cards added on both sides", () => {
  const merged = mergeProjects(project([card("1")]), project([card("1"), card("mine")], 1), project([card("1"), card("theirs")], 2));
  assert.deepEqual(ids(merged), ["1", "theirs", "mine"]);
  assert.equal(merged.updatedAt, "2026-01-01T00:02:00.000Z");
});

test("applies deletions from either side", () => {
  const base = project([card("1"), card("2"), card("3")]);
  assert.deepEqual(ids(mergeProjects(base, project([card("2"), card("3")], 1), project([card("1"), card("2")], 2))), ["2"]);
});

test("keeps a card that was deleted on one side and rewritten on the other", () => {
  const base = project([card("1"), card("2")]);
  assert.deepEqual(ids(mergeProjects(base, project([card("2")], 1), project([card("1", "better"), card("2")], 2))), ["1", "2"]);
  assert.deepEqual(ids(mergeProjects(base, project([card("1", "better"), card("2")], 1), project([card("2")], 2))), ["2", "1"]);
});

test("combines a rename, an answer edit and reviews", () => {
  const base = project([card("1")]);
  const mine = {...project([card("1", "a", [{at: "2026-01-01T00:01:00.000Z", correct: true}])], 1), name: "Bio"};
  const theirs = project([card("1", "better", [{at: "2026-01-01T00:02:00.000Z", correct: false}])], 2);
  const merged = mergeProjects(base, mine, theirs);
  assert.equal(merged.name, "Bio");
  assert.equal(merged.cards[0].answer, "better");
  assert.deepEqual(merged.cards[0].reviews?.map((review) => review.correct), [true, false]);
});

test("without a starting point, keeps every card and the newer text", () => {
  const merged = mergeProjects(undefined, project([card("1", "old"), card("2")], 1), project([card("1", "new"), card("3")], 2));
  assert.deepEqual(ids(merged), ["1", "3", "2"]);
  assert.equal(merged.cards[0].answer, "new");
});

test("reading keeps unknown fields and gives cards steady, unique ids", () => {
  const file = {id: "p", name: "n", tags: ["x"], cards: [{question: "q", answer: "a", image: "i.png"}, {question: "q", answer: "a"}, {id: "z", question: "", answer: ""}]};
  const first = parseProject(file)!;
  assert.deepEqual(first, parseProject(file));
  assert.equal(new Set(ids(first)).size, 3);
  assert.deepEqual((first as unknown as {tags: string[]}).tags, ["x"]);
  assert.equal((first.cards[0] as unknown as {image: string}).image, "i.png");
});

test("practices weak cards first, then new, then the longest unseen", () => {
  const seen = (day: number, correct: boolean) => [{at: `2026-01-0${day}T00:00:00.000Z`, correct}];
  const cards = [card("recent", "a", seen(3, true)), card("old", "a", seen(1, true)), card("new"), card("weak", "a", seen(2, false))];
  assert.deepEqual(practiceOrder(cards).map(({id}) => id), ["weak", "new", "old", "recent"]);
});

test("a missed card stops being weak after enough right answers", () => {
  let current = project([card("1")]);
  const answer = (correct: boolean) => {
    current = addReviews(current, new Map([["1", correct]]));
    return cardStatus(current.cards[0]);
  };
  assert.deepEqual([answer(false), answer(true), answer(true), answer(true)], ["weak", "weak", "weak", "known"]);
});
