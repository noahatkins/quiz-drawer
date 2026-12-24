"use client";
import {useState} from "react";
import {Folder, HardDrive} from "lucide-react";
import {useStore} from "@/app/lib/StoreProvider";
import {BraveHint} from "./BraveHint";
import {Dialog} from "./Dialog";

const action = "label text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-ink disabled:text-muted disabled:no-underline";

/** One quiet line that says where projects are saved, with the actions that fit. */
export function FolderLine() {
  const {folderName, previousFolder, folderSupported, blockedByBrave, chooseFolder, reopenFolder, syncFolder} = useStore();
  const [showHint, setShowHint] = useState(false);
  const [sync, setSync] = useState<"idle" | "busy" | "done">("idle");

  const handleSync = async () => {
    setSync("busy");
    const ok = await syncFolder();
    setSync(ok ? "done" : "idle");
    if (ok) setTimeout(() => setSync("idle"), 2000);
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
      <span className="flex min-w-0 items-center gap-2 font-mono text-sm text-muted">
        {folderName ? <Folder size={16} className="shrink-0" /> : <HardDrive size={16} className="shrink-0" />}
        <span className="truncate">{folderName ? `${folderName} / projects` : "Saved in this browser"}</span>
      </span>
      {folderName && (
        <button type="button" onClick={handleSync} disabled={sync !== "idle"} className={action}>
          <span role="status">{sync === "busy" ? "Syncing" : sync === "done" ? "Synced" : "Sync"}</span>
        </button>
      )}
      {!folderName && previousFolder && (
        <button type="button" onClick={reopenFolder} className={action}>
          Reopen {previousFolder}
        </button>
      )}
      {(folderSupported || blockedByBrave) && (
        <button type="button" onClick={folderSupported ? chooseFolder : () => setShowHint(true)} className={action}>
          {folderName ? "Change folder" : "Select folder"}
        </button>
      )}
      {showHint && (
        <Dialog title="Turn on folder access" onClose={() => setShowHint(false)}>
          <BraveHint />
        </Dialog>
      )}
    </div>
  );
}
