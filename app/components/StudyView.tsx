"use client";
import Link from "next/link";
import {useCallback, useEffect, useState} from "react";
import {motion, useReducedMotion} from "framer-motion";
import {ArrowLeft, ArrowRight, Check, Plus, RotateCcw, X} from "lucide-react";
import {addReviews, cardStatus, practiceOrder} from "@/app/lib/reviews";
import {useStore} from "@/app/lib/StoreProvider";
import {CardComposer} from "./CardComposer";
import {Dialog} from "./Dialog";
import {NotFound} from "./NotFound";

export function StudyView({id, weakOnly = false}: {id: string; weakOnly?: boolean}) {
  const {projects, updateProject} = useStore();
  const [writing, setWriting] = useState(false);
  const project = projects.find((item) => item.id === id);
  // A fixed list of cards to practice, or null for the whole project. Fixed so cards don't move as answers come in.
  const [picked, setPicked] = useState<string[] | null>(() => (weakOnly && project ? practiceOrder(project.cards.filter((card) => cardStatus(card) === "weak")).map((card) => card.id) : null));
  const cards = picked ? picked.flatMap((cardId) => project?.cards.find((card) => card.id === cardId) ?? []) : (project?.cards ?? []);
  const total = cards.length;
  const [results, setResults] = useState<Map<string, boolean>>(new Map());
  const [finished, setFinished] = useState(false);
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const reducedMotion = useReducedMotion();
  // Cards can disappear if the folder changes while studying.
  const index = Math.min(position, Math.max(total - 1, 0));

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= total) return;
      setPosition(next);
      setFlipped(false);
    },
    [total]
  );

  const card = cards[index];
  const answer = useCallback(
    (correct: boolean) => {
      if (!card || !flipped) return;
      updateProject(id, (current) => addReviews(current, new Map([[card.id, correct]])));
      setResults((current) => new Map(current).set(card.id, correct));
      if (index + 1 < total) goTo(index + 1);
      else setFinished(true);
    },
    [card, flipped, goTo, id, index, total, updateProject]
  );

  const restart = (cardIds: string[] | null) => {
    setPicked(cardIds);
    setResults(new Map());
    setFinished(false);
    setPosition(0);
    setFlipped(false);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (finished || event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
      if (event.key === "ArrowLeft") goTo(index - 1);
      else if (event.key === "ArrowRight") goTo(index + 1);
      else if (event.key === "1" && flipped) answer(false);
      else if (event.key === "2" && flipped) answer(true);
      // A focused button or link handles the space bar itself.
      else if (event.key === " " && !(event.target as HTMLElement).closest("button, a")) setFlipped((value) => !value);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [answer, finished, flipped, goTo, index]);

  if (!project) return <NotFound />;

  const back = (
    <Link href={`/project/${encodeURIComponent(id)}`} className="label inline-flex min-w-0 items-center gap-2 text-muted hover:text-ink">
      <ArrowLeft size={16} className="shrink-0" /> <span className="truncate">{project.name}</span>
    </Link>
  );

  const writeButton = (
    <button type="button" onClick={() => setWriting(true)} className="label inline-flex shrink-0 items-center gap-2 text-muted hover:text-ink">
      <Plus size={16} /> Add card
    </button>
  );

  const writeDialog = writing && (
    <Dialog title="Add a card" onClose={() => setWriting(false)} wide>
      <CardComposer
        projectId={id}
        onAdd={(cards) => updateProject(id, (current) => ({...current, cards: [...current.cards, ...cards]}))}
        onUndo={(ids) => updateProject(id, (current) => ({...current, cards: current.cards.filter((card) => !ids.includes(card.id))}))}
      />
    </Dialog>
  );

  if (!total && picked) {
    return (
      <>
        {back}
        <div className="m-auto text-center">
          <p className="mb-6 text-muted">No weak cards right now.</p>
          <button type="button" onClick={() => restart(null)} className="label btn btn-primary">
            Study every card
          </button>
        </div>
      </>
    );
  }

  if (finished) {
    const missed = [...results].filter(([, correct]) => !correct).map(([cardId]) => cardId);
    return (
      <>
        {back}
        <div className="m-auto text-center">
          <h1 className="title-lg">
            {results.size - missed.length} of {results.size} right
          </h1>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {missed.length > 0 && (
              <button type="button" onClick={() => restart(missed)} className="label btn btn-primary">
                Practice {missed.length} missed
              </button>
            )}
            <button type="button" onClick={() => restart(picked)} className="label btn">
              <RotateCcw size={16} /> Study again
            </button>
          </div>
        </div>
      </>
    );
  }

  if (!total) {
    return (
      <>
        {back}
        <div className="m-auto text-center">
          <p className="mb-6 text-muted">This project has no cards to study yet.</p>
          {writeButton}
        </div>
        {writeDialog}
      </>
    );
  }

  const face = "absolute inset-0 flex flex-col overflow-y-auto border border-line bg-surface p-6 text-left backface-hidden sm:p-8";

  return (
    <>
      <div className="flex items-center justify-between gap-6">
        {back}
        <div className="flex shrink-0 items-center gap-6">
          {writeButton}
          <span className="label text-muted">
            {index + 1} / {total}
          </span>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center py-10 perspective-distant">
        <button type="button" onClick={() => setFlipped(!flipped)} aria-label={flipped ? `Answer: ${card.answer}` : `Question: ${card.question}`} className="aspect-[4/3] w-full max-w-2xl sm:aspect-[3/2]">
          <motion.span key={card.id} initial={false} animate={{rotateY: flipped ? 180 : 0}} transition={{duration: reducedMotion ? 0 : 0.4}} className="relative block size-full transform-3d">
            <span className={face}>
              <span className="label text-muted">Question</span>
              <span className="title-md my-auto wrap-break-word">{card.question || "(blank)"}</span>
            </span>
            <span className={`${face} rotate-y-180`}>
              <span className="label text-muted">Answer</span>
              <span className="title-md my-auto wrap-break-word">{card.answer || "(blank)"}</span>
            </span>
          </motion.span>
        </button>
      </div>

      <div className="h-px bg-line">
        <div className="h-px bg-primary transition-[width]" style={{width: `${((index + 1) / total) * 100}%`}} />
      </div>
      <div className="mt-4 flex items-center justify-between gap-4">
        {flipped ? (
          <div className="flex gap-3">
            <button type="button" onClick={() => answer(false)} className="label btn">
              <X size={16} /> Missed it <span className="hidden text-muted sm:inline">1</span>
            </button>
            <button type="button" onClick={() => answer(true)} className="label btn btn-primary">
              <Check size={16} /> Got it <span className="hidden sm:inline">2</span>
            </button>
          </div>
        ) : (
          <p className="label hidden text-muted sm:block">Space to flip, arrows to move</p>
        )}
        <div className="ml-auto flex">
          <button type="button" onClick={() => goTo(0)} disabled={index === 0} aria-label="Start over" className="icon-btn">
            <RotateCcw size={20} />
          </button>
          <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Previous card" className="icon-btn">
            <ArrowLeft size={20} />
          </button>
          <button type="button" onClick={() => goTo(index + 1)} disabled={index === total - 1} aria-label="Next card" className="icon-btn">
            <ArrowRight size={20} />
          </button>
        </div>
      </div>
      {writeDialog}
    </>
  );
}
