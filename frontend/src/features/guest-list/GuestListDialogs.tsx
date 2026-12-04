import type { Reservation } from "../../api/reservationApi";
import { displayDate, formatStatus } from "./workflow";

interface RemoveProps {
  reservation: Reservation;
  serviceDate: string;
  pending: boolean;
  isError: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function RemoveGuestDialog({
  reservation,
  serviceDate,
  pending,
  isError,
  onCancel,
  onConfirm,
}: RemoveProps) {
  return (
    <div
      className="guest-list-dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="remove-guest-title"
    >
      <section className="guest-list-dialog">
        <h2
          id="remove-guest-title"
          className="guest-list-dialog-title"
        >
          Remove {reservation.requestedName} from the Guest List?
        </h2>
        <p className="guest-list-dialog-copy">
          This removes the guest from the list for {displayDate(serviceDate)} and releases any
          assigned bin. The reservation record remains in history.
        </p>
        {isError && (
          <p className="guest-list-dialog-error">Could not remove this guest. Please try again.</p>
        )}
        <div className="guest-list-dialog-actions">
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="guest-list-cancel-button"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="guest-list-danger-button"
          >
            {pending ? "Removing…" : "Remove guest"}
          </button>
        </div>
      </section>
    </div>
  );
}

interface UnmarkAttendanceProps {
  guestName: string;
  activityType: string;
  pending: boolean;
  isError: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function UnmarkAttendanceDialog({
  guestName,
  activityType,
  pending,
  isError,
  onCancel,
  onConfirm,
}: UnmarkAttendanceProps) {
  return (
    <div
      className="guest-list-dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unmark-attendance-title"
    >
      <section className="guest-list-dialog">
        <h2
          id="unmark-attendance-title"
          className="guest-list-dialog-title"
        >
          Unmark {guestName} as attending {activityType}?
        </h2>
        <p className="guest-list-dialog-copy">
          This removes the attendance record. The guest remains in the Guest List and attendance
          history.
        </p>
        {isError && (
          <p className="guest-list-dialog-error">Could not unmark attendance. Please try again.</p>
        )}
        <div className="guest-list-dialog-actions">
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="guest-list-cancel-button"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="guest-list-danger-button"
          >
            {pending ? "Unmarking…" : "Unmark attendance"}
          </button>
        </div>
      </section>
    </div>
  );
}

interface StatusProps {
  reservation: Reservation;
  status: string;
  pending: boolean;
  isError: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function StatusChangeDialog({
  reservation,
  status,
  pending,
  isError,
  onCancel,
  onConfirm,
}: StatusProps) {
  const isUnexpectedDeparture = ["LEFT_EARLY", "LEFT_LATE"].includes(status);
  return (
    <div
      className="guest-list-dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-change-title"
    >
      <section className="guest-list-dialog">
        <h2
          id="status-change-title"
          className="guest-list-dialog-title"
        >
          Change {reservation.requestedName} to {formatStatus(status)}?
        </h2>
        <p className="guest-list-dialog-copy">
          {isUnexpectedDeparture
            ? "This releases the assigned bin and marks its linens as needing cleaning. The last assigned bin will remain visible on the guest list for reference."
            : "This will unassign any selected bin and return the Bin field to “Select an option.”"}
        </p>
        {isError && (
          <p className="guest-list-dialog-error">Could not change this status. Please try again.</p>
        )}
        <div className="guest-list-dialog-actions">
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="guest-list-cancel-button"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="guest-list-danger-button"
          >
            {pending ? "Changing…" : "Change status"}
          </button>
        </div>
      </section>
    </div>
  );
}

interface BinReassignmentProps {
  reservation: Reservation;
  nextBinLabel: number | null;
  pending: boolean;
  isError: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function BinReassignmentDialog({
  reservation,
  nextBinLabel,
  pending,
  isError,
  onCancel,
  onConfirm,
}: BinReassignmentProps) {
  const action = nextBinLabel === null ? "Unassign" : "Reassign";
  const destination = nextBinLabel === null ? "Unassigned" : `Bin ${nextBinLabel}`;
  const isAssigningAfterRelease =
    reservation.assignedBinId === null &&
    (reservation.lastAssignedBinLabel !== null || reservation.lastBinWasUnassigned) &&
    nextBinLabel !== null;
  const isUnassigningAfterRelease =
    reservation.assignedBinId === null &&
    reservation.lastAssignedBinLabel !== null &&
    nextBinLabel === null;
  return (
    <div
      className="guest-list-dialog-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bin-reassignment-title"
    >
      <section className="guest-list-dialog">
        <h2
          id="bin-reassignment-title"
          className="guest-list-dialog-title"
        >
          {action} {reservation.requestedName}'s bin?
        </h2>
        <p className="guest-list-dialog-copy">
          {isAssigningAfterRelease ? (
            <>
              Assign {destination}? Last assigned:{" "}
              {reservation.lastBinWasUnassigned
                ? "Unassigned"
                : `Bin ${reservation.lastAssignedBinLabel}`}{" "}
              will keep its current storage-bin status. {destination} will be marked as needing
              cleaning, and its last-used date will use this Guest List’s date (
              {displayDate(reservation.serviceDate)}) only if that is newer than its current date.
            </>
          ) : isUnassigningAfterRelease ? (
            <>
              Mark this guest as Unassigned? Last assigned: Bin {reservation.lastAssignedBinLabel}{" "}
              will keep its current storage-bin status and last-used date.
            </>
          ) : (
            <>
              Change Bin {reservation.assignedBinLabel} to {destination}? The current bin will
              remain marked as needing cleaning. Its last-used date will not change.
            </>
          )}
        </p>
        {isError && (
          <p className="guest-list-dialog-error">
            Could not update the bin assignment. Please try again.
          </p>
        )}
        <div className="guest-list-dialog-actions">
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="guest-list-cancel-button"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="guest-list-danger-button"
          >
            {pending ? "Updating…" : `${action} bin`}
          </button>
        </div>
      </section>
    </div>
  );
}
