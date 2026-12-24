"use client";
import {useRef, useState, type ClipboardEvent, type KeyboardEvent} from "react";
import {Plus} from "lucide-react";
import {parseTable} from "@/app/lib/parseTable";
import type {Card} from "@/app/lib/types";

interface CardComposerProps {
  projectId: string;
  onAdd: (cards: Card[]) => void;
  onUndo: (ids: string[]) => void;
}

export const COMPOSER_QUESTION_ID = "new-question";

/** Writes cards without leaving the keyboard: Enter moves to the answer, then adds the card and starts the next. */
export function CardComposer({projectId, onAdd, onUndo}: CardComposerProps) {
  // An unfinished card survives moving between pages in this tab.
  const draftKey = `quizdrawer.draft.${projectId}`;
  const [draft, setDraft] = useState<{question: string; answer: string}>(() => {
    try {
      return {question: "", answer: "", ...JSON.parse(sessionStorage.getItem(draftKey) ?? "{}")};
    } catch {
      return {question: "", answer: ""};
    }
  });
  const [added, setAdded] = useState<string[]>([]);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const answerRef = useRef<HTMLTextAreaElement>(null);

  const update = (next: typeof draft) => {
    setDraft(next);
    if (next.question || next.answer) sessionStorage.setItem(draftKey, JSON.stringify(next));
    else sessionStorage.removeItem(draftKey);
  };

  const add = (entries: {question: string; answer: string}[]) => {
    const cards = entries.map((entry) => ({...entry, id: crypto.randomUUID()}));
    onAdd(cards);
    setAdded(cards.map((card) => card.id));
  };

  const submit = () => {
    const question = draft.question.trim();
    const answer = draft.answer.trim();
    if (!question) return questionRef.current?.focus();
    if (!answer) return answerRef.current?.focus();
    add([{question, answer}]);
    update({question: "", answer: ""});
    questionRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // isComposing: Enter is confirming a character in Japanese, Chinese and similar keyboards.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  };

  const onPaste = (event: ClipboardEvent) => {
    const cards = parseTable(event.clipboardData.getData("text/plain"));
    if (!cards) return;
    event.preventDefault();
    add(cards);
  };

  const field = "field block field-sizing-content max-h-40 min-h-12 resize-none";

  return (
    <form
      aria-label="Write a card"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor={COMPOSER_QUESTION_ID} className="label mb-1 block text-muted">
            Question
          </label>
          <textarea id={COMPOSER_QUESTION_ID} ref={questionRef} data-autofocus rows={1} enterKeyHint="next" value={draft.question} onChange={(event) => update({...draft, question: event.target.value})} onKeyDown={onKeyDown} onPaste={onPaste} className={field} />
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="new-answer" className="label mb-1 block text-muted">
            Answer
          </label>
          <textarea id="new-answer" ref={answerRef} rows={1} enterKeyHint="done" value={draft.answer} onChange={(event) => update({...draft, answer: event.target.value})} onKeyDown={onKeyDown} className={field} />
        </div>
        <button type="submit" className="label btn btn-primary min-h-12">
          <Plus size={16} /> Add card
        </button>
      </div>
      <div className="mt-2 flex min-h-6 flex-wrap items-center text-sm text-muted">
        <span role="status">{added.length > 0 && `Added ${added.length} ${added.length === 1 ? "card" : "cards"}.`}</span>
        {added.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              onUndo(added);
              setAdded([]);
              questionRef.current?.focus();
            }}
            className="ml-3 text-ink underline underline-offset-4"
          >
            Undo
          </button>
        ) : (
          <span>Press Enter to add. Paste two spreadsheet columns to add many.</span>
        )}
      </div>
    </form>
  );
}
