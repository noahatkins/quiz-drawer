import assert from "node:assert/strict";
import {mkdtemp, readdir, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {after, before, test} from "node:test";
import {Client} from "@modelcontextprotocol/client";
import {StdioClientTransport} from "@modelcontextprotocol/client/stdio";

let home: string;
const clients: Client[] = [];

async function connect() {
  const client = new Client({name: "test", version: "1"});
  await client.connect(new StdioClientTransport({command: process.execPath, args: ["plugin/server.mjs"], env: {...(process.env as Record<string, string>), HOME: home, USERPROFILE: home}}));
  clients.push(client);
  return async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({name, arguments: args});
    const text = (result.content as {text: string}[])[0].text;
    if (result.isError) throw new Error(text);
    return JSON.parse(text);
  };
}

before(async () => {
  home = await mkdtemp(join(tmpdir(), "quizdrawer-"));
});
after(async () => {
  await Promise.all(clients.map((client) => client.close()));
  await rm(home, {recursive: true, force: true});
});

test("makes, quizzes and edits cards in a folder shared by two AI tools", async () => {
  const [claude, codex] = [await connect(), await connect()];
  await assert.rejects(claude("list_projects"), /No Quiz Drawer folder/);
  await assert.rejects(claude("folder", {path: "relative"}), /full path/);
  await claude("folder", {path: "~/My Cards"});
  assert.equal((await codex("folder")).folder, join(home, "My Cards"));

  const made = await claude("create_project", {name: "Biology 101", cards: [{question: "What is ATP?", answer: "Energy carrier"}]});
  assert.equal(made.new, 1);

  // Both tools adding at once must not lose anything.
  const add = (tool: typeof claude, label: string) => Array.from({length: 8}, (_, i) => tool("add_cards", {project: "biology 101", cards: [{question: `${label} ${i}`, answer: "x"}]}));
  await Promise.all([...add(claude, "claude"), ...add(codex, "codex")]);
  const {cards} = await claude("read_project", {project: made.id});
  assert.equal(cards.length, 17);

  const repeat = await claude("add_cards", {project: made.id, cards: [{question: " what is  atp?", answer: "x"}]});
  assert.deepEqual([repeat.added, repeat.skipped], [0, 1]);

  await claude("record_answers", {project: made.id, answers: [{card_id: cards[5].id, correct: false}]});
  const quiz = await codex("get_quiz_cards", {project: made.id, count: 3});
  assert.equal(quiz.cards[0].id, cards[5].id);
  assert.equal((await codex("get_quiz_cards", {project: made.id, weak_only: true})).cards.length, 1);

  await claude("edit_cards", {project: made.id, edits: [{id: cards[5].id, answer: "fixed"}]});
  const edited = (await claude("read_project", {project: made.id})).cards[5];
  assert.deepEqual([edited.answer, edited.status], ["fixed", "weak"]);

  await assert.rejects(claude("delete_cards", {project: made.id, card_ids: [cards[0].id, "nope"]}), /Nothing was changed/);
  assert.equal((await claude("delete_cards", {project: made.id, card_ids: [cards[0].id]})).project.cards, 16);

  await writeFile(join(home, "My Cards", "projects", "broken.json"), "{");
  assert.deepEqual((await claude("list_projects")).unreadableFiles, ["broken.json"]);
  const files = await readdir(join(home, "My Cards", "projects"));
  assert.equal(files.length, 2, "no temporary files left behind");
  const saved = JSON.parse(await readFile(join(home, "My Cards", "projects", files.find((file) => file !== "broken.json")!), "utf8"));
  assert.equal(saved.cards.length, 16);
});
