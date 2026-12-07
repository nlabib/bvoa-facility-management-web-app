import { facilityId, rpc } from "../services/rpc";
import { supabase } from "../services/supabase";

/** Private Supabase Storage bucket for guest photos and signed agreements. */
export const GUEST_DOCUMENTS_BUCKET = "guest-documents";
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export type GuestDocumentKind = "PHOTO" | "RULES_AGREEMENT";

export interface GuestDocument {
  id: number;
  guestId: number;
  kind: GuestDocumentKind;
  storagePath: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
}

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];
export const ACCEPTED_TYPES: Record<GuestDocumentKind, string[]> = {
  PHOTO: PHOTO_TYPES,
  RULES_AGREEMENT: [...PHOTO_TYPES, "application/pdf"],
};

/** A reason the file can't be uploaded, or null when it's fine. */
export function documentFileProblem(kind: GuestDocumentKind, file: File): string | null {
  if (!ACCEPTED_TYPES[kind].includes(file.type)) {
    return kind === "PHOTO"
      ? "Choose a JPEG, PNG, WebP or HEIC photo."
      : "Choose a PDF or a photo of the signed agreement.";
  }
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_DOCUMENT_BYTES) return "Files must be smaller than 10 MB.";
  return null;
}

/** <facility>/<guest>/<kind>/<random>.<ext>, the layout the Storage policies expect. */
export function documentStoragePath(
  facility: number,
  guestId: number,
  kind: GuestDocumentKind,
  fileName: string,
  id: string = crypto.randomUUID(),
): string {
  const extension = /\.([a-z0-9]{1,8})$/i.exec(fileName)?.[1]?.toLowerCase();
  return `${facility}/${guestId}/${kind.toLowerCase()}/${id}${extension ? `.${extension}` : ""}`;
}

export function listGuestDocuments(guestId: number): Promise<GuestDocument[]> {
  return rpc<GuestDocument[]>("list_guest_documents", { p_guest_id: guestId });
}

async function removeFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  // Best effort: a leftover file is harmless because only recorded files are shown.
  await supabase.storage.from(GUEST_DOCUMENTS_BUCKET).remove(paths);
}

/** Uploads the file, records it as current, and deletes the file it replaced. */
export async function uploadGuestDocument(
  guestId: number,
  kind: GuestDocumentKind,
  file: File,
): Promise<GuestDocument> {
  if (facilityId === null) throw new Error("Select a facility before uploading documents");
  const problem = documentFileProblem(kind, file);
  if (problem) throw new Error(problem);

  const path = documentStoragePath(facilityId, guestId, kind, file.name);
  const { error } = await supabase.storage
    .from(GUEST_DOCUMENTS_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`The file could not be uploaded: ${error.message}`);

  try {
    const saved = await rpc<{ document: GuestDocument; replacedPath: string | null }>(
      "save_guest_document",
      {
        p_guest_id: guestId,
        p_kind: kind,
        p_storage_path: path,
        p_file_name: file.name,
        p_content_type: file.type,
        p_size_bytes: file.size,
      },
    );
    if (saved.replacedPath) await removeFiles([saved.replacedPath]);
    return saved.document;
  } catch (saveError) {
    await removeFiles([path]);
    throw saveError;
  }
}

export async function deleteGuestDocument(documentId: number): Promise<void> {
  const { deletedPath } = await rpc<{ deletedPath: string }>("delete_guest_document", {
    p_document_id: documentId,
  });
  await removeFiles([deletedPath]);
}

/** Removes a deleted guest's files from Storage (their records are already gone). */
export async function removeGuestDocumentFiles(documents: GuestDocument[]): Promise<void> {
  await removeFiles(documents.map((document) => document.storagePath));
}

/** A link that works for 10 minutes, for viewing or downloading a private file. */
export async function getDocumentUrl(document: GuestDocument, download = false): Promise<string> {
  const { data, error } = await supabase.storage
    .from(GUEST_DOCUMENTS_BUCKET)
    .createSignedUrl(document.storagePath, 600, download ? { download: document.fileName } : {});
  if (error || !data) throw new Error("The file could not be opened.");
  return data.signedUrl;
}

/** Ids of the given guests whose signed rules agreement is on file (#103). */
export function getRulesAgreementStatus(guestIds: number[]): Promise<number[]> {
  if (guestIds.length === 0) return Promise.resolve([]);
  return rpc<number[]>("list_rules_agreement_status", { p_guest_ids: guestIds });
}
