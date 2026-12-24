"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useState} from "react";
import {ArrowRight, Plus} from "lucide-react";
import {useStore} from "@/app/lib/StoreProvider";
import {Dialog} from "./Dialog";
import {FolderLine} from "./FolderLine";

const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, {month: "short", day: "numeric", year: "numeric"});

export function ProjectList() {
  const router = useRouter();
  const {projects, createProject} = useStore();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const sorted = [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="title-lg">Projects</h1>
          <FolderLine />
        </div>
        <button type="button" onClick={() => setCreating(true)} className="label btn btn-primary">
          <Plus size={16} /> New project
        </button>
      </div>

      {sorted.length ? (
        <ul className="border-t border-line">
          {sorted.map((project) => (
            <li key={project.id} className="border-b border-line">
              <Link href={`/project/${encodeURIComponent(project.id)}`} className="group flex items-center gap-4 py-5 transition-colors hover:bg-surface sm:px-4">
                <span className="min-w-0 flex-1 truncate text-xl">{project.name}</span>
                <span className="label shrink-0 text-muted">
                  {project.cards.length} {project.cards.length === 1 ? "card" : "cards"}
                </span>
                <span className="label hidden w-32 shrink-0 text-right text-muted sm:block">{formatDate(project.updatedAt)}</span>
                <ArrowRight size={18} className="shrink-0 text-muted group-hover:text-ink" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-y border-line py-12 text-center text-muted">No projects yet. Create one for each subject you’re studying.</p>
      )}

      {creating && (
        <Dialog title="New project" onClose={() => setCreating(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) router.push(`/project/${createProject(name.trim()).id}`);
            }}
          >
            <label htmlFor="project-name" className="label mb-3 block text-muted">
              Name
            </label>
            <input id="project-name" data-autofocus value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="Biology 101" className="field" />
            <button type="submit" disabled={!name.trim()} className="label btn btn-primary mt-6 w-full">
              Create project
            </button>
          </form>
        </Dialog>
      )}
    </>
  );
}
