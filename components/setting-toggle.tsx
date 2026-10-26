"use client";

import { useActionState } from "react";
import { setSetting } from "@/app/platform/actions";
import { idleState } from "@/lib/action-state";

export default function SettingToggle({
  settingKey,
  enabled,
}: {
  settingKey: string;
  enabled: boolean;
}) {
  const [state, action, pending] = useActionState(setSetting, idleState);

  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="key" value={settingKey} />
      <input type="hidden" name="value" value={String(!enabled)} />
      <button
        type="submit"
        disabled={pending}
        className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${
          enabled
            ? "border-line text-muted hover:text-danger"
            : "border-accent text-accent hover:bg-accent-soft"
        }`}
      >
        {pending ? "…" : enabled ? "Turn enforcement off" : "Turn enforcement on"}
      </button>
      {state.message && (
        <span
          className={`text-xs ${
            state.status === "error" ? "text-danger" : "text-ok"
          }`}
        >
          {state.message}
        </span>
      )}
    </form>
  );
}
