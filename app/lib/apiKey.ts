"use client";
import {useSyncExternalStore} from "react";

// The key stays in this browser. It is never written to the user's folder or to exports,
// because those may be synced or shared.
const KEY = "openai_api_key";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function setApiKey(value: string) {
  if (value.trim()) localStorage.setItem(KEY, value.trim());
  else localStorage.removeItem(KEY);
  listeners.forEach((listener) => listener());
}

export const useApiKey = () =>
  useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) ?? "",
    () => ""
  );
