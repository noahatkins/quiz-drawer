"use client";
import {useRef, useState} from "react";
import {setApiKey, useApiKey} from "@/app/lib/apiKey";
import {useStore} from "@/app/lib/StoreProvider";
import {BraveHint} from "./BraveHint";
import {Dialog} from "./Dialog";

export function SettingsDialog({onClose}: {onClose: () => void}) {
  const {status, projects, settings, updateSettings, folderName, folderSupported, blockedByBrave, error, chooseFolder, disconnectFolder, importProjects} = useStore();
  const apiKey = useApiKey();
  const importInput = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  const exportProjects = () => {
    const data = JSON.stringify({app: "quizdrawer", version: 1, exportedAt: new Date().toISOString(), projects}, null, 2);
    const url = URL.createObjectURL(new Blob([data], {type: "application/json"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = `quiz-drawer-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImport = async (file: File) => {
    try {
      const {added, skipped} = await importProjects(await file.text());
      setImportMessage(`Imported ${added}.${skipped ? ` Skipped ${skipped} that were invalid or already up to date.` : ""}`);
    } catch (error) {
      setImportMessage(error instanceof SyntaxError ? "That file isn't valid JSON." : error instanceof Error ? error.message : "Import failed.");
    }
  };

  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="space-y-8">
        <section>
          <h3 className="label mb-3 text-muted">Where projects are saved</h3>
          <p>{folderName ? `In the folder “${folderName}” on this computer.` : "In this browser only. Clearing your browsing data deletes them."}</p>
          {folderSupported ? (
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" onClick={async () => (await chooseFolder()) && onClose()} className="label btn">
                {folderName ? "Change folder" : "Select folder"}
              </button>
              {folderName && status === "ready" && (
                <button type="button" onClick={disconnectFolder} className="label btn">
                  Stop using folder
                </button>
              )}
            </div>
          ) : blockedByBrave ? (
            <div className="mt-4">
              <BraveHint />
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">Saving to a folder works in Chrome and Edge on a computer. Here, export a backup now and then.</p>
          )}
          {folderName && status === "ready" && <p className="mt-3 text-sm text-muted">Changing opens the projects in the new folder and leaves this one as it is. If you stop, your files stay put and this browser keeps a copy.</p>}
          {error && (
            <p role="alert" className="mt-3 text-danger">
              {error}
            </p>
          )}
        </section>

        {status === "ready" && (
          <section>
            <h3 className="label mb-3 text-muted">Backup</h3>
            <p className="mb-4 text-sm text-muted">Export downloads every project as one file. Import adds the projects from such a file, for example on another computer.</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={exportProjects} disabled={!projects.length} className="label btn">
                Export
              </button>
              <button type="button" onClick={() => importInput.current?.click()} className="label btn">
                Import
              </button>
              <input
                ref={importInput}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void handleImport(file);
                }}
              />
            </div>
            {importMessage && (
              <p role="status" className="mt-3 text-sm text-muted">
                {importMessage}
              </p>
            )}
          </section>
        )}

        <section>
          <label htmlFor="api-key" className="label mb-3 block text-muted">
            OpenAI API key
          </label>
          <input id="api-key" type="password" autoComplete="off" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="sk-..." className="field" />
          <p className="mt-2 text-sm text-muted">Kept in this browser, never in your folder. It passes through our server to OpenAI when you generate cards, and isn’t stored there.</p>
        </section>

        <fieldset disabled={status !== "ready"}>
          <legend className="label mb-3 text-muted">Theme</legend>
          <div className="flex gap-3">
            {(["light", "dark"] as const).map((theme) => (
              <button key={theme} type="button" aria-pressed={settings.theme === theme} onClick={() => updateSettings({theme})} className={`label btn flex-1 ${settings.theme === theme ? "border-ink" : ""}`}>
                {theme}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    </Dialog>
  );
}
