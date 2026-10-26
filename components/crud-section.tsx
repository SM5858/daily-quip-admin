"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import {
  createRecord,
  deleteRecord,
  updateRecord,
} from "@/app/platform/actions";
import { idleState } from "@/lib/action-state";

export type Field = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "number" | "checkbox" | "select";
  options?: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
  mono?: boolean;
  /** Shown in the row summary as well as the form. */
  summary?: boolean;
};

/**
 * A function prop cannot cross the server/client boundary, so each row carries
 * its summary as already-rendered JSX, which can.
 */
export type CrudRow = {
  id: string;
  values: Record<string, unknown>;
  summary: ReactNode;
};

const input =
  "w-full rounded-lg border border-line bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-accent";

function Submit({ label, busy }: { label: string; busy: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-9 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {pending ? busy : label}
    </button>
  );
}

function FieldInput({ field, value }: { field: Field; value?: unknown }) {
  const name = `f_${field.name}`;

  if (field.type === "checkbox") {
    return (
      <label className="flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" name={name} defaultChecked={Boolean(value)} />
        {field.label}
      </label>
    );
  }

  const control =
    field.type === "textarea" ? (
      <textarea
        name={name}
        rows={3}
        required={field.required}
        placeholder={field.placeholder}
        defaultValue={(value as string) ?? ""}
        className={`${input} ${field.mono ? "font-mono text-xs" : ""}`}
      />
    ) : field.type === "select" ? (
      <select
        name={name}
        required={field.required}
        defaultValue={(value as string) ?? ""}
        className={input}
      >
        <option value="">— none —</option>
        {field.options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    ) : (
      <input
        name={name}
        type={field.type === "number" ? "number" : "text"}
        required={field.required}
        placeholder={field.placeholder}
        defaultValue={(value as string | number | undefined) ?? ""}
        className={`${input} ${field.mono ? "font-mono text-xs" : ""}`}
      />
    );

  return (
    <label className="flex flex-col gap-1.5 text-xs font-medium">
      {field.label}
      {control}
    </label>
  );
}

function Fields({
  fields,
  values,
}: {
  fields: Field[];
  values?: Record<string, unknown>;
}) {
  const checkboxes = fields.filter((field) => field.type === "checkbox");
  const rest = fields.filter((field) => field.type !== "checkbox");

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {rest.map((field) => (
          <div
            key={field.name}
            className={field.type === "textarea" ? "sm:col-span-2" : ""}
          >
            <FieldInput field={field} value={values?.[field.name]} />
          </div>
        ))}
      </div>
      {checkboxes.length > 0 && (
        <div className="flex flex-wrap items-center gap-4">
          {checkboxes.map((field) => (
            <FieldInput key={field.name} field={field} value={values?.[field.name]} />
          ))}
        </div>
      )}
    </>
  );
}

function Message({ state }: { state: { status: string; message: string } }) {
  if (!state.message) return null;
  return (
    <span
      className={`text-xs ${
        state.status === "error" ? "text-danger" : "text-ok"
      }`}
    >
      {state.message}
    </span>
  );
}

function CreateForm({ table, fields }: { table: string; fields: Field[] }) {
  const [state, action] = useActionState(createRecord, idleState);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft"
      >
        + Add
      </button>
    );
  }

  return (
    <form
      action={action}
      className="flex w-full flex-col gap-3 rounded-xl border border-line bg-surface-2 p-4"
    >
      <input type="hidden" name="__table" value={table} />
      <Fields fields={fields} />
      <div className="flex items-center gap-3">
        <Submit label="Create" busy="Creating…" />
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-9 rounded-lg border border-line px-4 text-sm font-medium transition-colors hover:bg-surface"
        >
          Cancel
        </button>
        <Message state={state} />
      </div>
    </form>
  );
}

function RowCard({
  table,
  fields,
  row,
  canUpdate,
  canDelete,
}: {
  table: string;
  fields: Field[];
  row: CrudRow;
  canUpdate: boolean;
  canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saveState, saveAction] = useActionState(updateRecord, idleState);
  const [deleteState, deleteAction] = useActionState(deleteRecord, idleState);

  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      {editing ? (
        <form action={saveAction} className="flex flex-col gap-3">
          <input type="hidden" name="__table" value={table} />
          <input type="hidden" name="__id" value={row.id} />
          <Fields fields={fields} values={row.values} />
          <div className="flex items-center gap-3">
            <Submit label="Save" busy="Saving…" />
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-9 rounded-lg border border-line px-4 text-sm font-medium transition-colors hover:bg-surface-2"
            >
              Cancel
            </button>
            <Message state={saveState} />
          </div>
        </form>
      ) : (
        <>
          {row.summary}
          {(canUpdate || canDelete) && (
            <div className="mt-3 flex items-center gap-4">
              {canUpdate && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Edit
                </button>
              )}
              {canDelete &&
                (confirming ? (
                  <form action={deleteAction} className="flex items-center gap-2">
                    <input type="hidden" name="__table" value={table} />
                    <input type="hidden" name="__id" value={row.id} />
                    <span className="text-xs text-muted">Delete?</span>
                    <button
                      type="submit"
                      className="text-xs font-semibold text-danger hover:underline"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(false)}
                      className="text-xs text-muted hover:underline"
                    >
                      No
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    className="text-xs text-muted hover:text-danger"
                  >
                    Delete
                  </button>
                ))}
              <Message state={deleteState} />
            </div>
          )}
        </>
      )}
    </li>
  );
}

export default function CrudSection({
  table,
  fields,
  rows,
  canCreate = true,
  canUpdate = true,
  canDelete = true,
  empty = "Nothing here yet.",
}: {
  table: string;
  fields: Field[];
  rows: CrudRow[];
  canCreate?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  empty?: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      {canCreate && (
        <div className="flex">
          <CreateForm table={table} fields={fields} />
        </div>
      )}

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
          {empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <RowCard
              key={row.id}
              table={table}
              fields={fields}
              row={row}
              canUpdate={canUpdate}
              canDelete={canDelete}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
