"use client";

import { useState, useTransition } from "react";
import { saveMix } from "@/app/platform/actions";
import { toast } from "@/components/toaster";

type Chain = { id: string; name: string; mix_weight: number };

const COLORS = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
];

/** Whole percentages that always add up to 100 (largest remainder). */
function shares(weights: number[]) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return weights.map(() => 0);

  const exact = weights.map((weight) => (weight / total) * 100);
  const whole = exact.map(Math.floor);
  let left = 100 - whole.reduce((sum, value) => sum + value, 0);

  const order = exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest);
  for (const { index } of order) {
    if (left <= 0) break;
    whole[index] += 1;
    left -= 1;
  }
  return whole;
}

/**
 * The mix used to be a number field per chain: type 30, save, read the new
 * percentage, do the arithmetic for the other chain in your head. Here every
 * slider moves one shared bar, so the trade-off is visible before it is saved.
 */
export default function MixBoard({ chains }: { chains: Chain[] }) {
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [saving, startTransition] = useTransition();

  const weights = chains.map((chain) => draft[chain.id] ?? chain.mix_weight);
  const saved = shares(chains.map((chain) => chain.mix_weight));
  const live = shares(weights);
  const dirty = chains.some((chain, index) => weights[index] !== chain.mix_weight);
  const allZero = weights.every((weight) => weight === 0);

  if (chains.length === 0) {
    return (
      <p className="text-sm text-muted">
        No chain is enabled, so the app falls back to its built-in prompt.
      </p>
    );
  }

  const save = () => {
    startTransition(async () => {
      const before = chains.map((chain) => ({
        id: chain.id,
        mix_weight: chain.mix_weight,
      }));
      const result = await saveMix(
        chains.map((chain, index) => ({ id: chain.id, mix_weight: weights[index] }))
      );
      if (!result.ok) {
        toast(result.message, { tone: "error" });
        return;
      }
      setDraft({});
      toast("Mix saved. It applies from the next caption.", {
        undo: async () => {
          const undone = await saveMix(before);
          toast(undone.ok ? "Mix put back." : undone.message, {
            tone: undone.ok ? "ok" : "error",
          });
        },
      });
    });
  };

  return (
    <div>
      <div
        className="flex h-9 w-full overflow-hidden rounded-lg bg-surface-2"
        role="img"
        aria-label={chains
          .map((chain, index) => `${chain.name} ${live[index]}%`)
          .join(", ")}
      >
        {chains.map((chain, index) => (
          <div
            key={chain.id}
            style={{
              width: `${live[index]}%`,
              background: COLORS[index % COLORS.length],
            }}
            className="flex items-center justify-center overflow-hidden border-r-2 border-surface text-[11px] font-semibold text-white transition-[width] duration-150 last:border-r-0"
          >
            {live[index] >= 9 ? `${live[index]}%` : ""}
          </div>
        ))}
      </div>

      <p className="mt-2 text-xs text-muted" aria-live="polite">
        {allZero
          ? "Every chain is at zero — at least one needs a weight."
          : `Out of every 100 captions: ${chains
              .map((chain, index) => `${live[index]} ${chain.name}`)
              .join(" · ")}`}
      </p>

      <ul className="mt-5 flex flex-col gap-4">
        {chains.map((chain, index) => {
          const change = live[index] - saved[index];
          return (
            <li key={chain.id} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[11rem_1fr_5.5rem]">
              <label
                htmlFor={`mix-${chain.id}`}
                className="flex items-center gap-2 text-sm font-medium"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ background: COLORS[index % COLORS.length] }}
                />
                {chain.name}
              </label>
              <input
                id={`mix-${chain.id}`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={weights[index]}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    [chain.id]: Number(event.target.value),
                  }))
                }
                className="h-6 w-full cursor-pointer"
              />
              <span className="text-right text-sm tabular-nums">
                <strong>{live[index]}%</strong>
                {change !== 0 && (
                  <span className={`ml-1.5 text-xs ${change > 0 ? "text-ok" : "text-danger"}`}>
                    {change > 0 ? "+" : "−"}
                    {Math.abs(change)}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          disabled={!dirty || saving || allZero}
          onClick={save}
          className="h-9 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save the mix"}
        </button>
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={() => setDraft({})}
          className="h-9 rounded-lg border border-line px-4 text-sm font-medium transition-colors hover:bg-surface-2 disabled:opacity-40"
        >
          Reset
        </button>
        <span className="text-xs text-muted">
          {dirty
            ? "Not saved yet — the board still uses the old mix."
            : "This is what the public app is using right now."}
        </span>
      </div>
    </div>
  );
}
