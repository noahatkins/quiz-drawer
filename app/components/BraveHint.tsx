"use client";
import {useState} from "react";

const FLAG = "brave://flags/#file-system-access-api";

/** Brave ships with folder access off. Pages can't link to browser settings, so offer the address to copy. */
export function BraveHint() {
  const [copied, setCopied] = useState(false);

  return (
    <div>
      <p className="text-muted">Brave turns folder access off by default. To use a folder, paste this address into a new tab, set it to Enabled and relaunch Brave.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code className="border border-line px-3 py-2 font-mono text-xs break-all">{FLAG}</code>
        <button type="button" onClick={() => navigator.clipboard.writeText(FLAG).then(() => setCopied(true), () => {})} className="label btn">
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
