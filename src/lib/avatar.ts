import { supabase } from "@/integrations/supabase/client";

/** Bucket that holds profile photos. Files live under avatars/<user id>/. */
export const AVATAR_BUCKET = "avatars";

/** Turn a stored avatar path into a public URL. */
export function avatarUrl(path: string | null | undefined): string {
  if (!path) return "";
  const trimmed = path.trim();
  if (!trimmed) return "";
  if (/^(https?:\/\/|data:)/i.test(trimmed)) return trimmed;
  const clean = trimmed.replace(/^\/+/, "").replace(new RegExp(`^${AVATAR_BUCKET}/`), "");
  if (!clean) return "";
  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(clean).data.publicUrl;
}

/** The storage path for a user's avatar, inside that user's own folder. */
export function avatarPathFor(userId: string, fileName: string): string {
  // Drop any path separators and dot segments so a name can never climb out
  // of the caller's own folder.
  const safe = fileName
    .split(/[/\\]/)
    .filter((part) => part !== "" && part !== "." && part !== "..")
    .join("-")
    .replace(/[^a-zA-Z0-9._-]/g, "-");
  return `${userId}/${safe || "avatar"}`;
}

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type AvatarUploadResult =
  { ok: true; path: string } | { ok: false; reason: "type" | "size" | "upload" };

/**
 * Upload a profile photo into the user's own folder. The bucket's RLS only
 * allows writes under `avatars/<auth.uid()>/`, so the path is built here.
 */
export async function uploadAvatar(userId: string, file: File): Promise<AvatarUploadResult> {
  if (!AVATAR_MIME_TYPES.includes(file.type)) return { ok: false, reason: "type" };
  if (file.size <= 0 || file.size > AVATAR_MAX_BYTES) return { ok: false, reason: "size" };

  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  // A unique name per upload: the storage upsert path performs an UPDATE
  // first, which the owner-scoped update policy rejects for a file that does
  // not exist yet. A fresh name always takes the plain INSERT path.
  const path = avatarPathFor(userId, `avatar-${crypto.randomUUID()}.${extension}`);

  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { ok: false, reason: "upload" };
  return { ok: true, path };
}

/** Remove a user's avatar file. Missing files are not an error. */
export async function deleteAvatar(path: string): Promise<boolean> {
  if (!path) return true;
  const clean = path.replace(/^\/+/, "").replace(new RegExp(`^${AVATAR_BUCKET}/`), "");
  if (!clean) return true;
  const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([clean]);
  return !error;
}
