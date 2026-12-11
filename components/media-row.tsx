"use client";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  banTerm,
  deleteMedia,
  setPublished,
  undoBan,
  updateMedia,
} from "@/app/media/actions";
import { idleState } from "@/lib/action-state";
import { Badge } from "@/components/ui";
import { toast } from "@/components/toaster";
import { formatDateTime } from "@/lib/date";
import type { Scored } from "@/lib/stats";

export type MediaItem = Scored & { author: string };

const field =
  "w-full rounded-lg border border-line bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-accent";

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Caption text with banned words underlined and the search term marked. */
function Marked({
  text,
  banned,
  query,
}: {
  text: string;
  banned: string[];
  query: string;
}) {
  const needles = [...banned, query].filter((needle) => needle.length > 1);
  if (needles.length === 0) return <>{text}</>;

  const pattern = new RegExp(
    `(${needles
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join("|")})`,
    "gi"
  );
  const bannedSet = new Set(banned.map((term) => term.toLowerCase()));

  const parts: ReactNode[] = text.split(pattern).map((part, index) => {
    if (index % 2 === 0) return part;
    return bannedSet.has(part.toLowerCase()) ? (
      <span key={index} className="banned-word" title="Banned word">
        {part}
      </span>
    ) : (
      <mark key={index} className="rounded bg-warn-soft px-0.5 text-foreground">
        {part}
      </mark>
    );
  });

  return <>{parts}</>;
}

type Pick = { text: string; x: number; y: number };

export default function MediaRow({
  item,
  banned,
  corpus,
  query,
}: {
  item: MediaItem;
  /** Enabled banned terms, lower-cased. */
  banned: string[];
  /** Every posted caption, lower-cased — to say how far a phrase has spread. */
  corpus: string[];
  query: string;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [typing, setTyping] = useState(false);
  const [pick, setPick] = useState<Pick | null>(null);
  const [busy, startTransition] = useTransition();
  const [saveState, saveAction] = useActionState(updateMedia, idleState);
  const [deleteState, deleteAction] = useActionState(deleteMedia, idleState);

  const captionRef = useRef<HTMLParagraphElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  // Select any word or phrase in the caption and the popover appears over it.
  const readSelection = () => {
    const selection = window.getSelection();
    const caption = captionRef.current;
    if (!selection || selection.isCollapsed || !caption) return setPick(null);

    const range = selection.getRangeAt(0);
    if (!caption.contains(range.commonAncestorContainer)) return setPick(null);

    const text = selection
      .toString()
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}]+$/gu, "");
    if (text.length < 2 || text.length > 40) return setPick(null);

    const rect = range.getBoundingClientRect();
    setPick({ text, x: rect.left + rect.width / 2, y: rect.top - 8 });
  };

  useEffect(() => {
    if (!pick) return;
    const close = () => setPick(null);
    const onDown = (event: MouseEvent) => {
      if (popRef.current?.contains(event.target as Node)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pick]);

  const ban = (phrase: string) => {
    startTransition(async () => {
      const result = await banTerm(phrase);
      setPick(null);
      setTyping(false);
      window.getSelection()?.removeAllRanges();

      if (!result.ok) {
        toast(result.message, { tone: "error" });
        return;
      }
      if (result.alreadyBanned) {
        toast(`“${result.term}” is already banned.`);
        return;
      }
      toast(`“${result.term}” is banned. The next caption is told to avoid it.`, {
        undo: async () => {
          const undone = await undoBan(result.id, result.previous);
          toast(
            undone.ok ? `“${result.term}” is allowed again.` : undone.message,
            { tone: undone.ok ? "ok" : "error" }
          );
        },
      });
    });
  };

  const publish = (published: boolean, offerUndo = true) => {
    startTransition(async () => {
      const result = await setPublished(item.id, published);
      if (!result.ok) {
        toast(result.message, { tone: "error" });
        return;
      }
      toast(
        published
          ? "Back on the board."
          : "Taken off the board. Nothing was deleted.",
        offerUndo ? { undo: () => publish(!published, false) } : {}
      );
    });
  };

  const spread = pick
    ? corpus.filter((content) => content.includes(pick.text.toLowerCase())).length
    : 0;

  return (
    <li
      className={`rounded-xl border border-line bg-surface p-4 transition-opacity ${
        busy ? "opacity-60" : ""
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        {item.published ? (
          <Badge tone="ok">published</Badge>
        ) : (
          <Badge tone="warn">draft</Badge>
        )}
        {item.is_house ? <Badge tone="accent">house</Badge> : null}
        <span>{item.author}</span>
        <span>·</span>
        <span>{formatDateTime(item.created_at)}</span>
        <span className="ml-auto font-semibold tabular-nums text-foreground">
          {item.score > 0 ? `+${item.score}` : item.score}
          <span className="ml-2 font-normal text-muted">
            {item.upvotes}↑ {item.downvotes}↓
          </span>
        </span>
      </div>

      {editing ? (
        <form action={saveAction} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={item.id} />
          <label className="flex flex-col gap-1.5 text-xs font-medium">
            Topic
            <input name="topic" defaultValue={item.topic} className={field} />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium">
            Caption
            <textarea
              name="content"
              rows={3}
              defaultValue={item.content}
              className={field}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                name="published"
                defaultChecked={item.published}
              />
              published
            </label>
            <button
              type="submit"
              className="h-9 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-9 rounded-lg border border-line px-4 text-sm font-medium transition-colors hover:bg-surface-2"
            >
              Cancel
            </button>
            {saveState.message && (
              <span
                className={`text-xs ${
                  saveState.status === "error" ? "text-danger" : "text-ok"
                }`}
              >
                {saveState.message}
              </span>
            )}
          </div>
        </form>
      ) : (
        <>
          <p
            ref={captionRef}
            onMouseUp={readSelection}
            className="cursor-text text-sm leading-6"
          >
            <Marked text={item.content} banned={banned} query={query} />
          </p>
          <p className="mt-2 text-xs text-muted">{item.topic}</p>

          <details className="mt-2">
            <summary className="cursor-pointer text-xs text-muted hover:text-foreground">
              prompt &amp; model
            </summary>
            <div className="mt-2 rounded-lg bg-surface-2 p-3">
              {item.user_input && (
                <p className="mb-2 text-xs text-muted">
                  <span className="font-semibold">Angle:</span> {item.user_input}
                </p>
              )}
              <pre className="whitespace-pre-wrap font-mono text-[11px] leading-5 text-muted">
                {item.prompt}
              </pre>
              <p className="mt-2 text-xs text-muted">model: {item.model}</p>
            </div>
          </details>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => publish(!item.published)}
              className="text-xs font-medium text-accent hover:underline disabled:opacity-50"
            >
              {item.published ? "Take down" : "Put on the board"}
            </button>

            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-xs font-medium text-accent hover:underline"
            >
              Edit
            </button>

            {typing ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const value = new FormData(event.currentTarget).get("phrase");
                  ban(String(value ?? ""));
                }}
              >
                <input
                  name="phrase"
                  autoFocus
                  aria-label="Word or phrase to ban"
                  placeholder="word or phrase"
                  className="h-7 w-36 rounded-md border border-line bg-background px-2 text-xs outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="text-xs font-semibold text-danger hover:underline"
                >
                  Ban
                </button>
                <button
                  type="button"
                  onClick={() => setTyping(false)}
                  className="text-xs text-muted hover:underline"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setTyping(true)}
                className="text-xs text-muted hover:text-foreground"
              >
                Ban a word…
              </button>
            )}

            {confirming ? (
              <form
                action={deleteAction}
                className="ml-auto flex items-center gap-2"
              >
                <input type="hidden" name="id" value={item.id} />
                <span className="text-xs text-muted">Delete for good?</span>
                <button
                  type="submit"
                  className="text-xs font-semibold text-danger hover:underline"
                >
                  Yes, delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="text-xs text-muted hover:underline"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="ml-auto text-xs text-muted hover:text-danger"
              >
                Delete
              </button>
            )}

            {deleteState.message && (
              <span className="text-xs text-danger">{deleteState.message}</span>
            )}
          </div>
        </>
      )}

      {pick && (
        <div
          ref={popRef}
          role="dialog"
          aria-label={`Actions for “${pick.text}”`}
          style={{ left: pick.x, top: pick.y }}
          className="pop-in fixed z-30 flex items-center gap-1 rounded-xl border border-line bg-foreground p-1 text-xs text-background shadow-xl"
          onMouseDown={(event) => event.preventDefault()}
        >
          <button
            type="button"
            disabled={busy}
            onClick={() => ban(pick.text)}
            className="rounded-lg bg-danger px-2.5 py-1.5 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Ban “{pick.text}”
          </button>
          <Link
            href={`/media?q=${encodeURIComponent(pick.text)}`}
            className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-background/15"
          >
            in {spread} {spread === 1 ? "caption" : "captions"} →
          </Link>
        </div>
      )}
    </li>
  );
}
