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

export function GuestListNotesPanel({ reservation, draft, pending, isError, onDraftChange, onClose, onSave }: Props) {
  return <section className="guest-list-notes"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Notes: {reservation.requestedName}</h2><button type="button" onClick={onClose} className="min-h-10 rounded border border-gray-300 px-3 text-sm font-medium text-gray-700 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-700">Close Notes</button></div>
    <textarea value={draft} onChange={(event) => onDraftChange(event.target.value)} placeholder="Add a note…" className="guest-list-note-input mt-3" />
    <p className="mt-1 text-xs text-gray-500">Clear the field and save to remove this note.</p>
    <button type="button" disabled={pending} onClick={onSave} className="guest-list-primary-button mt-3 rounded px-3 py-2 text-sm disabled:opacity-50">{pending ? "Saving…" : "Save note"}</button>
    {isError && <p className="mt-2 text-sm text-red-600">Could not save the note.</p>}
  </section>;
}
