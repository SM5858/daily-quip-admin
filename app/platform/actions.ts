"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperadmin } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";

type ColumnType = "text" | "number" | "boolean";

/**
 * The table name arrives from the form, so it is checked against this
 * allowlist — along with the columns and the operations each table permits.
 * RLS is still the real enforcement (every policy here tests
 * `public.is_superadmin()`); this just keeps a generic form from being a
 * generic write primitive.
 */
const TABLES: Record<
  string,
  { path: string; columns: Record<string, ColumnType>; ops: ("c" | "u" | "d")[] }
> = {
  terms: {
    path: "/terms",
    columns: { term: "text", definition: "text", kind: "text", enabled: "boolean" },
    ops: ["c", "u", "d"],
  },
  llm_providers: {
    path: "/models",
    columns: { slug: "text", name: "text", base_url: "text", notes: "text", enabled: "boolean" },
    ops: ["c", "u", "d"],
  },
  llm_models: {
    path: "/models",
    columns: {
      provider_id: "text", model_id: "text", label: "text", notes: "text",
      modality: "text", sort_order: "number", is_default: "boolean",
      enabled: "boolean",
    },
    ops: ["c", "u", "d"],
  },
  generation_examples: {
    path: "/prompts",
    columns: { chain_id: "text", input: "text", output: "text", sort_order: "number", enabled: "boolean" },
    ops: ["c", "u", "d"],
  },
  allowed_signup_domains: {
    path: "/access",
    columns: { domain: "text", note: "text", enabled: "boolean" },
    ops: ["c", "u", "d"],
  },
  whitelisted_emails: {
    path: "/access",
    columns: { email: "text", note: "text", enabled: "boolean" },
    ops: ["c", "u", "d"],
  },
  // The assignment asks for chains to be readable and the *mix* to be
  // updatable — so update only, and only those two columns.
  prompt_chains: {
    path: "/prompts",
    columns: { mix_weight: "number", enabled: "boolean" },
    ops: ["u"],
  },
};

function coerce(type: ColumnType, raw: FormDataEntryValue | null) {
  if (type === "boolean") return raw === "on" || raw === "true";
  if (type === "number") {
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
  const text = String(raw ?? "").trim();
  return text === "" ? null : text;
}

function payloadFrom(
  columns: Record<string, ColumnType>,
  formData: FormData
) {
  const payload: Record<string, unknown> = {};
  for (const [column, type] of Object.entries(columns)) {
    // Unchecked checkboxes are absent from FormData, which is why booleans are
    // read by name rather than by presence.
    if (type !== "boolean" && !formData.has(`f_${column}`)) continue;
    payload[column] = coerce(type, formData.get(`f_${column}`));
  }
  return payload;
}

type Resolved =
  | { ok: false; error: string }
  | { ok: true; table: string; spec: (typeof TABLES)[string] };

function resolve(formData: FormData, op: "c" | "u" | "d"): Resolved {
  const table = String(formData.get("__table") ?? "");
  const spec = TABLES[table];
  if (!spec) return { ok: false, error: `Unknown table: ${table}` };
  if (!spec.ops.includes(op)) {
    return { ok: false, error: "That table does not allow this operation." };
  }
  return { ok: true, table, spec };
}

export async function createRecord(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireSuperadmin();
  const resolved = resolve(formData, "c");
  if (!resolved.ok) return { status: "error", message: resolved.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from(resolved.table)
    .insert(payloadFrom(resolved.spec.columns, formData));

  if (error) return { status: "error", message: error.message };

  revalidatePath(resolved.spec.path);
  return { status: "success", message: "Added." };
}

export async function updateRecord(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireSuperadmin();
  const resolved = resolve(formData, "u");
  if (!resolved.ok) return { status: "error", message: resolved.error };

  const id = String(formData.get("__id") ?? "");
  if (!id) return { status: "error", message: "Missing row id." };

  const supabase = await createClient();
  const { error } = await supabase
    .from(resolved.table)
    .update(payloadFrom(resolved.spec.columns, formData))
    .eq("id", id);

  if (error) return { status: "error", message: error.message };

  revalidatePath(resolved.spec.path);
  return { status: "success", message: "Saved." };
}

export async function deleteRecord(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireSuperadmin();
  const resolved = resolve(formData, "d");
  if (!resolved.ok) return { status: "error", message: resolved.error };

  const id = String(formData.get("__id") ?? "");
  if (!id) return { status: "error", message: "Missing row id." };

  const supabase = await createClient();
  const { error } = await supabase.from(resolved.table).delete().eq("id", id);

  if (error) return { status: "error", message: error.message };

  revalidatePath(resolved.spec.path);
  return { status: "success", message: "Deleted." };
}

const SETTINGS = ["enforce_signup_restrictions"];

export async function setSetting(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireSuperadmin();

  const key = String(formData.get("key") ?? "");
  if (!SETTINGS.includes(key)) {
    return { status: "error", message: `Unknown setting: ${key}` };
  }

  const value = formData.get("value") === "true";
  const supabase = await createClient();
  const { error } = await supabase
    .from("app_settings")
    .update({ value, updated_at: new Date().toISOString() })
    .eq("key", key);

  if (error) return { status: "error", message: error.message };

  revalidatePath("/access");
  return {
    status: "success",
    message: value ? "Restriction enabled." : "Restriction disabled.",
  };
}

/**
 * Saves the whole mix at once, from the slider board on /prompts. Only caption
 * chains can be touched, and only their weight.
 */
export async function saveMix(
  entries: { id: string; mix_weight: number }[]
): Promise<{ ok: boolean; message: string }> {
  await requireSuperadmin();

  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 50) {
    return { ok: false, message: "Nothing to save." };
  }

  const clean = entries.map((entry) => ({
    id: String(entry.id),
    mix_weight: Math.round(Number(entry.mix_weight)),
  }));

  if (clean.some((entry) => !(entry.mix_weight >= 0 && entry.mix_weight <= 100))) {
    return { ok: false, message: "A weight has to be between 0 and 100." };
  }
  if (clean.every((entry) => entry.mix_weight === 0)) {
    return { ok: false, message: "At least one chain needs a weight above zero." };
  }

  const supabase = await createClient();
  for (const entry of clean) {
    const { error } = await supabase
      .from("prompt_chains")
      .update({ mix_weight: entry.mix_weight })
      .eq("id", entry.id)
      .eq("kind", "caption");
    if (error) return { ok: false, message: error.message };
  }

  revalidatePath("/prompts");
  return { ok: true, message: "Mix saved." };
}
