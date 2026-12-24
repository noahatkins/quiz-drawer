import {randomUUID} from "node:crypto";
import {McpServer} from "@modelcontextprotocol/server";
import {serveStdio} from "@modelcontextprotocol/server/stdio";
import {z} from "zod";
import {addReviews, cardStatus, practiceOrder} from "../../app/lib/reviews";
import type {Card, Project} from "../../app/lib/types";
import {version} from "../plugin.json";
import {changeProject, createProject, currentFolder, getProject, listProjects, setFolder} from "./folder";

const reply = (data: unknown) => ({content: [{type: "text" as const, text: JSON.stringify(data, null, 2)}]});

const project = z.string().min(1).describe("Project name or id");
const text = z.string().trim().min(1);
const newCards = z.array(z.object({question: text, answer: text})).max(200).describe("Plain text only: Markdown isn't rendered");

const summary = ({id, name, cards, updatedAt}: Project) => ({
  id,
  name,
  cards: cards.length,
  weak: cards.filter((card) => cardStatus(card) === "weak").length,
  new: cards.filter((card) => cardStatus(card) === "new").length,
  updatedAt,
});

const describeCard = (card: Card) => ({id: card.id, question: card.question, answer: card.answer, status: cardStatus(card)});

const key = (question: string) => question.trim().replace(/\s+/g, " ").toLowerCase();

/** Leaves out cards whose question is already there, so repeating a call is harmless. */
function withoutRepeats(cards: {question: string; answer: string}[], existing: Card[]): Card[] {
  const seen = new Set(existing.map((card) => key(card.question)));
  return cards.flatMap(({question, answer}) => {
    if (seen.has(key(question))) return [];
    seen.add(key(question));
    return [{id: randomUUID(), question, answer}];
  });
}

function assertCards(project: Project, ids: string[]) {
  const known = new Set(project.cards.map((card) => card.id));
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length) throw new Error(`"${project.name}" has no card with id ${missing.join(", ")}. Nothing was changed.`);
}

function createServer() {
  const server = new McpServer(
    {name: "quiz-drawer", version},
    {instructions: "Flashcards saved as files in a folder on the user's computer, shared with the Quiz Drawer web app. Changes show up in the app within a few seconds."}
  );

  server.registerTool(
    "folder",
    {
      title: "Quiz Drawer folder",
      description: "Shows the folder flashcards are saved in, or changes it when given a path. The folder is created if needed. Only pass a path the user chose.",
      inputSchema: z.object({path: z.string().min(1).optional().describe("Full path to the folder. Leave out to see the current one.")}),
      annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false},
    },
    async ({path}) => reply({folder: path ? await setFolder(path) : await currentFolder()})
  );

  server.registerTool(
    "list_projects",
    {
      title: "List projects",
      description: "Lists flashcard projects with how many cards are weak (recently missed) or new (never studied).",
      inputSchema: z.object({}),
      annotations: {readOnlyHint: true, openWorldHint: false},
    },
    async () => {
      const {projects, skipped} = await listProjects();
      return reply({projects: projects.map(summary), ...(skipped.length ? {unreadableFiles: skipped} : {})});
    }
  );

  server.registerTool(
    "read_project",
    {
      title: "Read project",
      description: "Returns every card in a project, with ids for editing.",
      inputSchema: z.object({project}),
      annotations: {readOnlyHint: true, openWorldHint: false},
    },
    async ({project}) => {
      const found = await getProject(project);
      return reply({...summary(found), cards: found.cards.map(describeCard)});
    }
  );

  server.registerTool(
    "create_project",
    {
      title: "Create project",
      description: "Creates a flashcard project, optionally with its first cards. Check list_projects first so an existing project isn't duplicated.",
      inputSchema: z.object({name: text, cards: newCards.optional()}),
      annotations: {readOnlyHint: false, destructiveHint: false, openWorldHint: false},
    },
    async ({name, cards = []}) => reply(summary(await createProject(name.replace(/\s+/g, " "), withoutRepeats(cards, []))))
  );

  server.registerTool(
    "rename_project",
    {
      title: "Rename project",
      description: "Changes a project's name.",
      inputSchema: z.object({project, name: text}),
      annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false},
    },
    async ({project, name}) => reply(summary(await changeProject(project, (current) => ({...current, name: name.replace(/\s+/g, " ")}))))
  );

  server.registerTool(
    "add_cards",
    {
      title: "Add cards",
      description: "Adds flashcards to a project. Cards whose question is already in the project are skipped.",
      inputSchema: z.object({project, cards: newCards.min(1)}),
      annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false},
    },
    async ({project, cards}) => {
      let added = 0;
      const saved = await changeProject(project, (current) => {
        const fresh = withoutRepeats(cards, current.cards);
        added = fresh.length;
        return {...current, cards: [...current.cards, ...fresh]};
      });
      return reply({added, skipped: cards.length - added, project: summary(saved)});
    }
  );

  server.registerTool(
    "edit_cards",
    {
      title: "Edit cards",
      description: "Changes the question or answer of existing cards.",
      inputSchema: z.object({project, edits: z.array(z.object({id: z.string(), question: text.optional(), answer: text.optional()})).min(1)}),
      annotations: {readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false},
    },
    async ({project, edits}) => {
      const saved = await changeProject(project, (current) => {
        assertCards(current, edits.map(({id}) => id));
        const changes = new Map(edits.map((edit) => [edit.id, edit]));
        return {
          ...current,
          cards: current.cards.map((card) => {
            const edit = changes.get(card.id);
            return edit ? {...card, question: edit.question ?? card.question, answer: edit.answer ?? card.answer} : card;
          }),
        };
      });
      return reply({edited: edits.length, project: summary(saved)});
    }
  );

  server.registerTool(
    "delete_cards",
    {
      title: "Delete cards",
      description: "Permanently deletes cards and their study history. Only use when the user asked for it.",
      inputSchema: z.object({project, card_ids: z.array(z.string()).min(1)}),
      annotations: {readOnlyHint: false, destructiveHint: true, openWorldHint: false},
    },
    async ({project, card_ids}) => {
      const saved = await changeProject(project, (current) => {
        assertCards(current, card_ids);
        return {...current, cards: current.cards.filter((card) => !card_ids.includes(card.id))};
      });
      return reply({deleted: new Set(card_ids).size, project: summary(saved)});
    }
  );

  server.registerTool(
    "get_quiz_cards",
    {
      title: "Get cards to quiz",
      description: "Picks the cards most worth practicing: weak ones first, then new ones, then those not seen for longest.",
      inputSchema: z.object({project, count: z.number().int().min(1).max(50).default(10), weak_only: z.boolean().default(false)}),
      annotations: {readOnlyHint: true, openWorldHint: false},
    },
    async ({project, count, weak_only}) => {
      const found = await getProject(project);
      const cards = practiceOrder(found.cards).filter((card) => !weak_only || cardStatus(card) === "weak");
      return reply({project: found.name, cards: cards.slice(0, count).map(describeCard)});
    }
  );

  server.registerTool(
    "record_answers",
    {
      title: "Record answers",
      description: "Saves whether the user got each card right. This is what decides which cards count as weak. Record each attempt once.",
      inputSchema: z.object({project, answers: z.array(z.object({card_id: z.string(), correct: z.boolean()})).min(1)}),
      annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false},
    },
    async ({project, answers}) => {
      const at = new Date().toISOString();
      const saved = await changeProject(project, (current) => {
        assertCards(current, answers.map(({card_id}) => card_id));
        return addReviews(current, new Map(answers.map(({card_id, correct}) => [card_id, correct])), at);
      });
      return reply({recorded: answers.length, project: summary(saved)});
    }
  );

  return server;
}

serveStdio(createServer, {onerror: (error) => console.error(error)});
