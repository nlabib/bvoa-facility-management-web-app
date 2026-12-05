import type { Reservation } from "../../api/reservationApi";

interface Props {
  reservation: Reservation;
  draft: string;
  pending: boolean;
  isError: boolean;
  onDraftChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}

export function GuestListNotesPanel({
  reservation,
  draft,
  pending,
  isError,
  onDraftChange,
  onClose,
  onSave,
}: Props) {
  return (
    <section className="guest-list-notes">
      <div className="guest-list-panel-header">
        <h2 className="guest-list-panel-title">Notes: {reservation.requestedName}</h2>
        <button
          type="button"
          onClick={onClose}
          className="guest-list-panel-close"
        >
          Close Notes
        </button>
      </div>
      <textarea
        value={draft}
        onChange={(event) => onDraftChange(event.target.value)}
        placeholder="Add a note…"
        className="guest-list-note-input guest-list-note-input--spaced"
      />
      <p className="guest-list-note-help">Clear the field and save to remove this note.</p>
      <button
        type="button"
        disabled={pending}
        onClick={onSave}
        className="guest-list-primary-button guest-list-primary-button--spaced"
      >
        {pending ? "Saving…" : "Save note"}
      </button>
      {isError && <p className="guest-list-panel-error">Could not save the note.</p>}
    </section>
  );
}
