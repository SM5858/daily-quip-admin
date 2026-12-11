"use client";

import { useSyncExternalStore } from "react";

/**
 * One small notification stack for the whole console. A destructive-looking
 * action (taking a caption down, banning a word) answers with a toast that
 * carries its own Undo, so nothing needs an "are you sure?" first.
 */

export type Toast = {
  id: number;
  message: string;
  tone: "ok" | "error";
  undo?: () => void | Promise<void>;
};

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const EMPTY: Toast[] = [];

function emit() {
  for (const listener of listeners) listener();
}

function dismiss(id: number) {
  toasts = toasts.filter((item) => item.id !== id);
  emit();
}

export function toast(
  message: string,
  options: { tone?: "ok" | "error"; undo?: Toast["undo"] } = {}
) {
  const id = nextId++;
  toasts = [
    ...toasts.slice(-2),
    { id, message, tone: options.tone ?? "ok", undo: options.undo },
  ];
  emit();
  // Long enough to read the sentence and still reach Undo.
  setTimeout(() => dismiss(id), options.undo ? 8000 : 4500);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export default function Toaster() {
  const items = useSyncExternalStore(
    subscribe,
    () => toasts,
    () => EMPTY
  );

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4"
    >
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className="toast-in pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border border-line bg-foreground py-2.5 pl-4 pr-2.5 text-sm text-background shadow-lg"
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              item.tone === "error" ? "bg-danger" : "bg-ok"
            }`}
          />
          <span className="leading-5">{item.message}</span>
          {item.undo && (
            <button
              type="button"
              onClick={() => {
                dismiss(item.id);
                void item.undo?.();
              }}
              className="ml-1 shrink-0 rounded-lg bg-background/15 px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-background/25"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => dismiss(item.id)}
            className="shrink-0 rounded-lg px-1.5 py-1 text-xs opacity-60 transition-opacity hover:opacity-100"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
