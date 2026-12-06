import { useId, useRef, useState } from "react";
import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Trash2, Upload } from "lucide-react";

import {
  ACCEPTED_TYPES,
  deleteGuestDocument,
  getDocumentUrl,
  listGuestDocuments,
  uploadGuestDocument,
  type GuestDocument,
  type GuestDocumentKind,
} from "../../api/guestDocumentsApi";
import { guestDocumentsQueryKey } from "./guestDocumentsQuery";
import "./guest-documents.css";
import "./guest-dialog.css";

function errorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    if (error.response?.status === 403)
      return "You don't have permission to change this guest's documents.";
    return error.response?.data?.message ?? fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

function formatUploaded(document: GuestDocument) {
  const when = new Date(document.uploadedAt).toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `Uploaded ${when} by ${document.uploadedBy}`;
}

function DocumentCard({
  guestId,
  kind,
  title,
  description,
  document,
}: {
  guestId: number;
  kind: GuestDocumentKind;
  title: string;
  description: string;
  document: GuestDocument | undefined;
}) {
  const ids = useId();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["guests", guestId] });
  const preview = useQuery({
    queryKey: ["guest-document-url", document?.storagePath],
    queryFn: () => getDocumentUrl(document!),
    enabled: document !== undefined && document.contentType.startsWith("image/"),
    staleTime: 5 * 60 * 1000,
  });
  const upload = useMutation({
    mutationFn: (file: File) => uploadGuestDocument(guestId, kind, file),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => deleteGuestDocument(document!.id),
    onSuccess: () => {
      setConfirmDelete(false);
      return refresh();
    },
  });

  const open = async (download: boolean) => {
    if (!document) return;
    setOpenError(null);
    try {
      window.open(await getDocumentUrl(document, download), "_blank", "noopener");
    } catch (error) {
      setOpenError(errorMessage(error, "The file could not be opened."));
    }
  };

  const pending = upload.isPending || remove.isPending;
  const error = upload.error;

  return (
    <section
      className="guest-document"
      aria-labelledby={`${ids}-title`}
    >
      <div className="guest-document__header">
        <div>
          <h3
            id={`${ids}-title`}
            className="guest-document__title"
          >
            {title}
            <span
              className={`guest-document__status guest-document__status--${document ? "done" : "missing"}`}
            >
              {document ? "On file" : "Not on file"}
            </span>
          </h3>
          <p className="guest-document__hint">{description}</p>
        </div>
      </div>

      {document &&
        (document.contentType.startsWith("image/") && preview.data ? (
          <img
            src={preview.data}
            alt={title}
            className="guest-document__preview"
          />
        ) : (
          <p className="guest-document__file">
            <FileText size={18} />
            {document.fileName}
          </p>
        ))}
      {document && <p className="guest-document__meta">{formatUploaded(document)}</p>}

      <input
        ref={input}
        type="file"
        accept={ACCEPTED_TYPES[kind].join(",")}
        className="guest-document__input"
        aria-label={`Choose a file for ${title}`}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) upload.mutate(file);
        }}
      />
      <div className="guest-document__actions">
        <button
          type="button"
          disabled={pending}
          onClick={() => input.current?.click()}
          className="guest-document__button guest-document__button--primary"
        >
          <Upload size={16} />
          {upload.isPending ? "Uploading…" : document ? "Replace" : "Upload"}
        </button>
        {document && (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => void open(false)}
              className="guest-document__button"
            >
              <FileText size={16} />
              View
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => void open(true)}
              className="guest-document__button"
            >
              <Download size={16} />
              Download
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                remove.reset();
                setConfirmDelete(true);
              }}
              className="guest-document__button guest-document__button--danger"
            >
              <Trash2 size={16} />
              Delete
            </button>
          </>
        )}
      </div>
      {(error || openError) && (
        <p
          role="alert"
          className="guest-document__error"
        >
          {openError ?? errorMessage(error, "Something went wrong. Please try again.")}
        </p>
      )}
      {confirmDelete && document && (
        <div className="guest-dialog-overlay">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`${ids}-delete-title`}
            aria-describedby={`${ids}-delete-description`}
            className="guest-dialog"
          >
            <h2
              id={`${ids}-delete-title`}
              className="guest-dialog__title"
            >
              Delete {title}?
            </h2>
            <p
              id={`${ids}-delete-description`}
              className="guest-dialog__copy"
            >
              Are you sure you want to delete <strong>{document.fileName}</strong>? This action
              cannot be undone.
            </p>
            {remove.isError && (
              <p
                role="alert"
                className="guest-dialog__error"
              >
                {errorMessage(remove.error, "The document could not be deleted.")}
              </p>
            )}
            <div className="guest-dialog__actions">
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => setConfirmDelete(false)}
                className="guest-dialog__button"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
                className="guest-dialog__button guest-dialog__button--danger"
              >
                {remove.isPending ? "Deleting…" : "Delete"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default function GuestDocumentsPanel({ guestId }: { guestId: number }) {
  const documents = useQuery({
    queryKey: guestDocumentsQueryKey(guestId),
    queryFn: () => listGuestDocuments(guestId),
  });
  const byKind = new Map((documents.data ?? []).map((document) => [document.kind, document]));

  if (documents.isPending) return <p className="guest-document__hint">Loading documents…</p>;
  if (documents.isError) {
    return (
      <p
        role="alert"
        className="guest-document__error"
      >
        {errorMessage(documents.error, "Documents could not be loaded.")}
      </p>
    );
  }

  return (
    <div className="ui-panel guest-documents">
      <DocumentCard
        guestId={guestId}
        kind="RULES_AGREEMENT"
        title="Signed rules agreement"
        description="Upload a photo or scan of the agreement the guest signed in person. The Guest List shows it as signed."
        document={byKind.get("RULES_AGREEMENT")}
      />
      <DocumentCard
        guestId={guestId}
        kind="PHOTO"
        title="Guest photo"
        description="Shown at the top of the guest's profile to help staff recognize them."
        document={byKind.get("PHOTO")}
      />
    </div>
  );
}
