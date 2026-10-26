"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperadmin } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";

const MAX_BYTES = 5 * 1024 * 1024;
const BUCKET = "avatars";

function extensionOf(file: File) {
  return file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
}

export async function uploadImage(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user } = await requireSuperadmin();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Choose an image first." };
  }
  if (!file.type.startsWith("image/")) {
    return { status: "error", message: "That file is not an image." };
  }
  if (file.size > MAX_BYTES) {
    return { status: "error", message: "Images must be 5 MB or smaller." };
  }

  // Replacing an existing file keeps its path; a new upload lands in a folder
  // named after the uploading admin, matching the bucket's folder convention.
  const existing = String(formData.get("path") ?? "").trim();
  const path = existing || `${user.id}/${Date.now()}.${extensionOf(file)}`;

  const supabase = await createClient();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: true });

  if (error) return { status: "error", message: error.message };

  revalidatePath("/images");
  return {
    status: "success",
    message: existing ? "Replaced." : "Uploaded.",
  };
}

export async function deleteImage(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireSuperadmin();

  const path = String(formData.get("path") ?? "");
  if (!path) return { status: "error", message: "Missing path." };

  const supabase = await createClient();
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) return { status: "error", message: error.message };

  revalidatePath("/images");
  return { status: "success", message: "Deleted." };
}
