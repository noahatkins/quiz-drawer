"use client";
import {useEffect, useRef, useState} from "react";
import {Trash2, Upload} from "lucide-react";
import {setApiKey, useApiKey} from "@/app/lib/apiKey";
import {useStore} from "@/app/lib/StoreProvider";
import {MAX_CARDS, MAX_UPLOAD_BYTES, type Card} from "@/app/lib/types";
import {Dialog} from "./Dialog";
import {EditableText} from "./EditableText";

export function GenerateDialog({onClose, onAdd}: {onClose: () => void; onAdd: (cards: Card[]) => void}) {
  const {settings, updateSettings} = useStore();
  const apiKey = useApiKey();
  const [keyDraft, setKeyDraft] = useState("");
  const [count, setCount] = useState(settings.cardCount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cards, setCards] = useState<Card[] | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  const generate = async (file: File) => {
    if (file.size > MAX_UPLOAD_BYTES) return setError("That file is larger than 4 MB.");
    setError(null);
    setBusy(true);
    if (count !== settings.cardCount) updateSettings({cardCount: count});

    const controller = new AbortController();
    request.current = controller;
    const body = new FormData();
    body.append("file", file);
    body.append("count", String(count));
    try {
      const response = await fetch("/api/chat", {method: "POST", headers: {"X-OpenAI-Key": apiKey}, body, signal: controller.signal});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(data?.error ?? "Something went wrong. Try again.");
      setCards(data.cards.map((card: Omit<Card, "id">) => ({...card, id: crypto.randomUUID()})));
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const change = (id: string, edit: Partial<Card>) => setCards((current) => current?.map((card) => (card.id === id ? {...card, ...edit} : card)) ?? null);

  if (cards) {
    return (
      <Dialog title="Review cards" onClose={onClose} wide keepOpenOnBackdrop>
        <ul className="max-h-[55vh] overflow-y-auto border-y border-line">
          {cards.map((card, index) => (
            <li key={card.id} className="flex gap-4 border-b border-line py-4 last:border-b-0">
              <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2 sm:gap-6">
                <EditableText label={`Question ${index + 1}`} value={card.question} onSave={(question) => change(card.id, {question})} />
                <EditableText label={`Answer ${index + 1}`} value={card.answer} onSave={(answer) => change(card.id, {answer})} className="text-muted" />
              </div>
              <button type="button" onClick={() => setCards(cards.filter((item) => item.id !== card.id))} aria-label={`Remove card ${index + 1}`} className="icon-btn -mt-2 hover:text-danger">
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={!cards.length}
          onClick={() => {
            onAdd(cards);
            onClose();
          }}
          className="label btn btn-primary mt-6 w-full"
        >
          Add {cards.length} {cards.length === 1 ? "card" : "cards"}
        </button>
      </Dialog>
    );
  }

  return (
    <Dialog title="Generate cards" onClose={onClose} keepOpenOnBackdrop={busy}>
      {apiKey ? (
        <div className="space-y-6">
          <div>
            <label htmlFor="card-count" className="label mb-3 flex justify-between text-muted">
              <span>Number of cards</span>
              <span className="text-ink">{count}</span>
            </label>
            <input id="card-count" type="range" min={1} max={MAX_CARDS} value={count} disabled={busy} onChange={(event) => setCount(Number(event.target.value))} className="w-full accent-primary" />
          </div>
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className="flex w-full flex-col items-center gap-3 border border-dashed border-line px-6 py-10 transition-colors enabled:hover:border-ink">
            <Upload size={22} className={busy ? "animate-pulse text-primary" : "text-muted"} />
            <span role="status">{busy ? "Reading your document and writing cards…" : "Choose a document"}</span>
            <span className="text-sm text-muted">PDF or TXT, up to 4 MB. Its text is sent to OpenAI.</span>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.pdf"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void generate(file);
            }}
          />
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setApiKey(keyDraft);
          }}
        >
          <p className="mb-6 text-muted">Cards are written by OpenAI using your own API key. It’s kept in this browser, never in your folder.</p>
          <label htmlFor="new-api-key" className="label mb-3 block text-muted">
            OpenAI API key
          </label>
          <input id="new-api-key" data-autofocus type="password" autoComplete="off" value={keyDraft} onChange={(event) => setKeyDraft(event.target.value)} placeholder="sk-..." className="field" />
          <button type="submit" disabled={!keyDraft.trim()} className="label btn btn-primary mt-6 w-full">
            Save key and continue
          </button>
        </form>
      )}
    </Dialog>
  );
}
