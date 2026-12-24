"use client";
import {useEffect, useRef, useState} from "react";

interface EditableTextProps {
  label: string;
  value: string;
  onSave: (value: string) => void;
  placeholder?: string;
  className?: string;
}

/** A text area that grows with its content and saves shortly after typing stops. */
export function EditableText({label, value, onSave, placeholder, className = ""}: EditableTextProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({draft, value, onSave});

  useEffect(() => {
    latest.current = {draft, value, onSave};
  });

  const flush = () => {
    clearTimeout(timer.current);
    const {draft, value, onSave} = latest.current;
    if (draft !== null && draft !== value) onSave(draft);
  };

  // Save pending text if the field goes away before the timer fires.
  useEffect(() => flush, []);

  return (
    <textarea
      aria-label={label}
      rows={1}
      value={draft ?? value}
      placeholder={placeholder}
      onChange={(event) => {
        setDraft(event.target.value);
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 500);
      }}
      onBlur={() => {
        flush();
        setDraft(null);
      }}
      className={`field-sizing-content w-full resize-none bg-transparent placeholder:text-muted ${className}`}
    />
  );
}
