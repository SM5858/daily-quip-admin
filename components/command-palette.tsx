"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Command = { label: string; hint: string; href: string; keywords?: string };

const COMMANDS: Command[] = [
  { label: "Overview", hint: "Page", href: "/", keywords: "home stats numbers" },
  { label: "Captions", hint: "Page", href: "/media", keywords: "ai media board" },
  { label: "Generation log", hint: "Page", href: "/requests", keywords: "requests errors" },
  { label: "Prompts and the mix", hint: "Page", href: "/prompts", keywords: "chains voice" },
  { label: "Campus vocabulary", hint: "Page", href: "/terms", keywords: "terms banned words" },
  { label: "Models", hint: "Page", href: "/models", keywords: "llm providers" },
  { label: "Images", hint: "Page", href: "/images", keywords: "avatars uploads" },
  { label: "Users", hint: "Page", href: "/users", keywords: "staff admins profiles" },
  { label: "Votes", hint: "Page", href: "/votes", keywords: "ballots" },
  { label: "Access", hint: "Page", href: "/access", keywords: "signup domains whitelist" },
  {
    label: "Captions nobody has voted on",
    hint: "Queue",
    href: "/media?filter=unseen",
    keywords: "unseen zero votes",
  },
  {
    label: "Captions the board is voting down",
    hint: "Queue",
    href: "/media?filter=sinking",
    keywords: "sinking negative downvoted",
  },
  {
    label: "House captions",
    hint: "Queue",
    href: "/media?filter=house",
    keywords: "quipbot seeded",
  },
];

/**
 * ⌘K from anywhere. Ten pages no longer fit a scrolling nav bar comfortably,
 * and the most common jump — "show me every caption that says X" — had no
 * route at all before this.
 */
export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isMac, setIsMac] = useState(true);

  const show = () => {
    setQuery("");
    setActive(0);
    setOpen(true);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuery("");
        setActive(0);
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    const frame = requestAnimationFrame(() =>
      setIsMac(/mac|iphone|ipad/i.test(navigator.userAgent))
    );
    return () => {
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return COMMANDS;
    const matches = COMMANDS.filter((command) =>
      `${command.label} ${command.keywords ?? ""}`.toLowerCase().includes(needle)
    );
    return [
      ...matches,
      {
        label: `Search captions for “${query.trim()}”`,
        hint: "Search",
        href: `/media?q=${encodeURIComponent(query.trim())}`,
      },
    ];
  }, [query]);

  const go = (command: Command | undefined) => {
    if (!command) return;
    setOpen(false);
    router.push(command.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="hidden shrink-0 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-foreground md:flex"
      >
        Jump to…
        <kbd className="rounded border border-line bg-surface-2 px-1.5 font-mono text-[10px]">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-40 flex items-start justify-center bg-black/40 px-4 pt-[14vh] backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Jump to a page or search captions"
            className="palette-in w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
          >
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setOpen(false);
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActive((index) => Math.min(index + 1, results.length - 1));
                }
                if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActive((index) => Math.max(index - 1, 0));
                }
                if (event.key === "Enter") {
                  event.preventDefault();
                  go(results[active]);
                }
              }}
              role="combobox"
              aria-expanded="true"
              aria-controls="palette-results"
              aria-activedescendant={`palette-${active}`}
              style={{ outline: "none" }}
              placeholder="Go to a page, or type a word to find it in captions"
              className="w-full border-b border-line bg-transparent px-4 py-3.5 text-sm outline-none placeholder:text-muted"
            />
            <ul
              id="palette-results"
              role="listbox"
              className="max-h-80 overflow-y-auto p-1.5"
            >
              {results.map((command, index) => (
                <li
                  key={command.href}
                  id={`palette-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    go(command);
                  }}
                  className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm ${
                    index === active ? "bg-accent-soft text-accent" : ""
                  }`}
                >
                  <span>{command.label}</span>
                  <span className="text-[11px] text-muted">{command.hint}</span>
                </li>
              ))}
            </ul>
            <p className="flex gap-4 border-t border-line px-4 py-2 text-[11px] text-muted">
              <span>↑↓ move</span>
              <span>↵ open</span>
              <span>esc close</span>
            </p>
          </div>
        </div>
      )}
    </>
  );
}
