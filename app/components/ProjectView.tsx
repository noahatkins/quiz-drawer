"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useState} from "react";
import {ArrowLeft, FileUp, Play, Plus, Trash2} from "lucide-react";
import {useStore} from "@/app/lib/StoreProvider";
import type {Card} from "@/app/lib/types";
import {Dialog} from "./Dialog";
import {EditableText} from "./EditableText";
import {GenerateDialog} from "./GenerateDialog";
import {NotFound} from "./NotFound";

export function ProjectView({id}: {id: string}) {
  const router = useRouter();
  const {projects, updateProject, deleteProject} = useStore();
  const [dialog, setDialog] = useState<"generate" | "delete" | null>(null);
  const project = projects.find((item) => item.id === id);

  if (!project) return <NotFound />;

  const addCards = (cards: Card[]) => updateProject(id, (current) => ({...current, cards: [...current.cards, ...cards]}));
  const editCard = (cardId: string, change: Partial<Card>) => updateProject(id, (current) => ({...current, cards: current.cards.map((card) => (card.id === cardId ? {...card, ...change} : card))}));
  const removeCard = (cardId: string) => updateProject(id, (current) => ({...current, cards: current.cards.filter((card) => card.id !== cardId)}));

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
        <button type="button" onClick={() => setDialog("generate")} className={`label btn ${project.cards.length ? "" : "btn-primary"}`}>
          <FileUp size={16} /> Generate from document
        </button>
        <button type="button" onClick={() => addCards([{id: crypto.randomUUID(), question: "", answer: ""}])} className="label btn">
          <Plus size={16} /> Add card
        </button>
        <button type="button" onClick={() => setDialog("delete")} className="label btn text-danger sm:ml-auto">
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
              <button type="button" onClick={() => removeCard(card.id)} aria-label={`Delete card ${index + 1}`} className="icon-btn -mt-2 hover:text-danger">
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="border-y border-line py-12 text-center text-muted">No cards yet. Generate some from a document, or write your own.</p>
      )}

      {dialog === "generate" && <GenerateDialog onClose={() => setDialog(null)} onAdd={addCards} />}
      {dialog === "delete" && (
        <Dialog title="Delete this project?" onClose={() => setDialog(null)}>
          <p className="text-muted">
            “{project.name}” and its {project.cards.length} {project.cards.length === 1 ? "card" : "cards"} will be permanently deleted.
          </p>
          <div className="mt-8 flex gap-3">
            <button type="button" onClick={() => setDialog(null)} className="label btn flex-1">
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                setDialog(null);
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
