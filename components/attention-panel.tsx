import Link from "next/link";
import type { Attention } from "@/lib/attention";

/**
 * The first thing on the overview: not another number, but the short list of
 * things the numbers imply somebody should do, each linking to where.
 */
export default function AttentionPanel({ attention }: { attention: Attention }) {
  const queue = [
    {
      count: attention.unseen,
      label: attention.unseen === 1 ? "caption has no votes" : "captions have no votes",
      detail: "On the board, and nobody has reacted either way.",
      href: "/media?filter=unseen",
      tone: "warn" as const,
    },
    {
      count: attention.sinking,
      label: attention.sinking === 1 ? "caption is being voted down" : "captions are being voted down",
      detail: "Net score of −2 or worse. Worth a look before more people see them.",
      href: "/media?filter=sinking",
      tone: "danger" as const,
    },
    {
      count: attention.failed,
      label:
        attention.failed === 1
          ? "generation failed this week"
          : "generations failed this week",
      detail:
        attention.lastError ??
        `Out of ${attention.recentRequests} attempts in the last seven days.`,
      href: "/requests",
      tone: "danger" as const,
    },
  ].filter((row) => row.count > 0);
  const nothingToDo = queue.length === 0 && attention.overused.length === 0;

  return (
    <section
      aria-labelledby="attention-title"
      className="mb-6 rounded-xl border border-line bg-surface"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-3.5">
        <h2 id="attention-title" className="text-sm font-semibold">
          Needs you today
        </h2>
        <p className="text-xs text-muted">
          Worked out from the same rows as the numbers below. Each line
          opens the place where it gets fixed.
        </p>
      </div>

      {nothingToDo ? (
        <p className="px-5 py-6 text-sm text-muted">
          Nothing is waiting. Every posted caption has a vote, nothing
          failed this week, and no phrase is repeating.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {queue.map((row) => (
            <li key={row.href}>
              <Link
                href={row.href}
                className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-2"
              >
                <span
                  className={`w-10 shrink-0 text-right text-2xl font-semibold tabular-nums ${
                    row.tone === "danger" ? "text-danger" : "text-warn"
                  }`}
                >
                  {row.count}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{row.label}</span>
                  <span className="block truncate text-xs text-muted">
                    {row.detail}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                >
                  →
                </span>
              </Link>
            </li>
          ))}

          {attention.overused.length > 0 && (
            <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
              <span className="w-10 shrink-0 text-right text-2xl font-semibold tabular-nums text-accent">
                {attention.overused.length}
              </span>
              <span className="min-w-0 flex-1 basis-56">
                <span className="block text-sm font-medium">
                  {attention.overused.length === 1
                    ? "phrase keeps coming back"
                    : "phrases keep coming back"}
                </span>
                <span className="block text-xs text-muted">
                  Not in the topic, not in the vocabulary, and in several
                  posted captions anyway. Open one to see them and ban it.
                </span>
              </span>
              <span className="flex flex-wrap gap-2">
                {attention.overused.map((row) => (
                  <Link
                    key={row.phrase}
                    href={`/media?q=${encodeURIComponent(row.phrase)}`}
                    className="rounded-full border border-line px-3 py-1 text-xs font-medium transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
                  >
                    {row.phrase}
                    <span className="ml-1.5 tabular-nums text-muted">
                      ×{row.count}
                    </span>
                  </Link>
                ))}
              </span>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
