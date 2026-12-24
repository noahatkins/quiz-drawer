"use client";
import {useEffect, useRef, type ReactNode} from "react";
import {X} from "lucide-react";

interface DialogProps {
  title: string;
  onClose: () => void;
  wide?: boolean;
  /** Prevents losing work through a stray click outside the dialog. */
  keepOpenOnBackdrop?: boolean;
  children: ReactNode;
}

export function Dialog({title, onClose, wide, keepOpenOnBackdrop, children}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // showModal() focuses the close button. Start in the marked field instead, if there is one.
    dialog?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !keepOpenOnBackdrop) onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] border border-line bg-surface text-ink backdrop:bg-black/60 ${wide ? "max-w-3xl" : "max-w-lg"}`}
    >
      <div className="p-6 sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 className="title-md">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn -mr-2 -mt-1">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
