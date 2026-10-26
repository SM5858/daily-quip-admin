"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { deleteImage, uploadImage } from "@/app/images/actions";
import { idleState } from "@/lib/action-state";
import type { StoredImage } from "@/lib/platform-types";

function Submit({ label, busy }: { label: string; busy: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-9 shrink-0 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {pending ? busy : label}
    </button>
  );
}

const fileInput =
  "text-sm text-muted file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground hover:file:bg-surface-2";

export function UploadForm() {
  const [state, action] = useActionState(uploadImage, idleState);

  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="file" name="file" accept="image/*" required className={fileInput} />
      <Submit label="Upload" busy="Uploading…" />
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

export function ImageCard({
  image,
  owner,
}: {
  image: StoredImage;
  owner: string;
}) {
  const [replacing, setReplacing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [replaceState, replaceAction] = useActionState(uploadImage, idleState);
  const [deleteState, deleteAction] = useActionState(deleteImage, idleState);

  const kb = image.size === null ? null : Math.round(image.size / 1024);

  return (
    <li className="flex flex-col rounded-xl border border-line bg-surface p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.url}
        alt={image.path}
        className="aspect-square w-full rounded-lg object-cover"
      />

      <p className="mt-2 truncate text-xs font-medium" title={owner}>
        {owner}
      </p>
      <p className="truncate font-mono text-[11px] text-muted" title={image.path}>
        {image.name}
        {kb !== null && ` · ${kb} KB`}
      </p>

      {replacing ? (
        <form action={replaceAction} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="path" value={image.path} />
          <input type="file" name="file" accept="image/*" required className={fileInput} />
          <div className="flex items-center gap-2">
            <Submit label="Replace" busy="…" />
            <button
              type="button"
              onClick={() => setReplacing(false)}
              className="text-xs text-muted hover:underline"
            >
              Cancel
            </button>
          </div>
          {replaceState.message && (
            <span className="text-xs text-danger">{replaceState.message}</span>
          )}
        </form>
      ) : (
        <div className="mt-2 flex items-center gap-3">
          <a
            href={image.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-accent hover:underline"
          >
            Open
          </a>
          <button
            type="button"
            onClick={() => setReplacing(true)}
            className="text-xs font-medium text-accent hover:underline"
          >
            Replace
          </button>
          {confirming ? (
            <form action={deleteAction} className="flex items-center gap-2">
              <input type="hidden" name="path" value={image.path} />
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
              className="ml-auto text-xs text-muted hover:text-danger"
            >
              Delete
            </button>
          )}
        </div>
      )}
      {deleteState.message && (
        <span className="mt-1 text-xs text-danger">{deleteState.message}</span>
      )}
    </li>
  );
}
