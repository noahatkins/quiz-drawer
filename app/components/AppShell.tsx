"use client";
import Link from "next/link";
import {useState, type ReactNode} from "react";
import {Settings as SettingsIcon} from "lucide-react";
import {useStore} from "@/app/lib/StoreProvider";
import {Logo} from "./Logo";
import {SettingsDialog} from "./SettingsDialog";

export function AppShell({children}: {children: ReactNode}) {
  const {status, folderName, folderSupported, error, warnings, hasUnsaved, retrySave, reconnectFolder, chooseFolder, disconnectFolder} = useStore();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col border-line sm:border-x">
      <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-8">
        <Link href="/" className="flex items-center gap-3 text-xl tracking-tight">
          <Logo />
          Quiz Drawer
        </Link>
        <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Settings" className="icon-btn">
          <SettingsIcon size={20} />
        </button>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 text-danger sm:px-8">
          <p>{error}</p>
          {hasUnsaved && status === "ready" && (
            <button type="button" onClick={retrySave} className="label btn">
              Try saving again
            </button>
          )}
        </div>
      )}
      {warnings.map((warning) => (
        <p key={warning} className="border-b border-line px-5 py-3 text-sm text-muted sm:px-8">
          {warning}
        </p>
      ))}

      <main className="flex flex-1 flex-col px-5 py-10 sm:px-8 sm:py-14">
        {status === "ready" && children}
        {status === "locked" && (
          <div className="m-auto max-w-lg text-center">
            <h1 className="title-lg">Open your folder</h1>
            <p className="mt-4 text-muted">Your projects are in “{folderName}”. The browser needs your OK to open it again.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={reconnectFolder} className="label btn btn-primary">
                Open {folderName}
              </button>
              {folderSupported && (
                <button type="button" onClick={chooseFolder} className="label btn">
                  Choose another folder
                </button>
              )}
            </div>
            <button type="button" onClick={disconnectFolder} className="mt-6 text-sm text-muted underline underline-offset-4 hover:text-ink">
              Continue without the folder
            </button>
          </div>
        )}
      </main>

      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
