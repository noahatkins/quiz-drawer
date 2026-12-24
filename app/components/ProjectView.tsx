"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useState} from "react";
import {ArrowLeft, PenLine, Play, Trash2} from "lucide-react";
import {cardStatus} from "@/app/lib/reviews";
import {useStore} from "@/app/lib/StoreProvider";
import type {Card} from "@/app/lib/types";
import {CardComposer, COMPOSER_QUESTION_ID} from "./CardComposer";
import {Dialog} from "./Dialog";
import {EditableText} from "./EditableText";
import {NotFound} from "./NotFound";

export function ProjectView({id}: {id: string}) {
  const router = useRouter();
  const {projects, updateProject, deleteProject} = useStore();
  const [deleting, setDeleting] = useState(false);
  const project = projects.find((item) => item.id === id);

  if (!project) return <NotFound />;

  const weak = project.cards.filter((card) => cardStatus(card) === "weak").length;
  const addCards = (cards: Card[]) => updateProject(id, (current) => ({...current, cards: [...current.cards, ...cards]}));
  const editCard = (cardId: string, change: Partial<Card>) => updateProject(id, (current) => ({...current, cards: current.cards.map((card) => (card.id === cardId ? {...card, ...change} : card))}));
  const removeCards = (ids: string[]) => updateProject(id, (current) => ({...current, cards: current.cards.filter((card) => !ids.includes(card.id))}));
  const writeCards = (cards: Card[]) => {
    addCards(cards);
    // Keep the newest card in view, just above the form.
    requestAnimationFrame(() => window.scrollTo({top: document.documentElement.scrollHeight}));
  };

  return (
    <>
      <Link href="/" className="label mb-6 inline-flex items-center gap-2 self-start text-muted hover:text-ink">
        <ArrowLeft size={16} /> Projects
      </Link>

      <EditableText label="Project name" value={project.name} onSave={(name) => name.trim() && updateProject(id, (current) => ({...current, name: name.replace(/\s+/g, " ").trim()}))} className="title-lg py-1" />

      <div className="mb-10 mt-6 flex flex-wrap gap-3">
        {project.cards.length > 0 && (
          <Link href={`/project/${encodeURIComponent(id)}/study`} className="label btn btn-primary">
            <Play size={16} /> Study
          </Link>
        )}
        {weak > 0 && (
          <Link href={`/project/${encodeURIComponent(id)}/study?cards=weak`} className="label btn">
            Practice {weak} weak
          </Link>
        )}
        <button type="button" onClick={() => document.getElementById(COMPOSER_QUESTION_ID)?.focus()} className={`label btn ${project.cards.length ? "" : "btn-primary"}`}>
          <PenLine size={16} /> Write a card
        </button>
        <button type="button" onClick={() => setDeleting(true)} className="label btn text-danger sm:ml-auto">
          Delete project
        </button>
      </div>

      {project.cards.length ? (
        <ol className="border-t border-line">
          {project.cards.map((card, index) => (
            <li key={card.id} className="flex gap-4 border-b border-line py-5">
              <span className="label w-6 shrink-0 pt-0.5 text-muted">{index + 1}</span>
              <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2 sm:gap-8">
                <EditableText label={`Question ${index + 1}`} value={card.question} placeholder="Question" onSave={(question) => editCard(card.id, {question})} />
                <EditableText label={`Answer ${index + 1}`} value={card.answer} placeholder="Answer" onSave={(answer) => editCard(card.id, {answer})} className="text-muted" />
              </div>
              <button type="button" onClick={() => removeCards([card.id])} aria-label={`Delete card ${index + 1}`} className="icon-btn -mt-2 hover:text-danger">
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="border-y border-line py-12 text-center text-muted">
          No cards yet. Write your first one below, or{" "}
          <a href="https://github.com/noahatkins/quiz-drawer#connect-your-agent" target="_blank" rel="noreferrer" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
            connect your AI agent
          </a>{" "}
          and ask it to make some.
        </p>
      )}

      <div className="mt-auto bg-page pt-8 sm:sticky sm:bottom-0 sm:pb-4">
        <CardComposer projectId={id} onAdd={writeCards} onUndo={removeCards} />
      </div>

      {deleting && (
        <Dialog title="Delete this project?" onClose={() => setDeleting(false)}>
          <p className="text-muted">
            “{project.name}” and its {project.cards.length} {project.cards.length === 1 ? "card" : "cards"} will be permanently deleted.
          </p>
          <div className="mt-8 flex gap-3">
            <button type="button" onClick={() => setDeleting(false)} className="label btn flex-1">
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                setDeleting(false);
                await deleteProject(id);
                router.push("/");
              }}
              className="label btn flex-1 text-danger"
            >
              Delete
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
