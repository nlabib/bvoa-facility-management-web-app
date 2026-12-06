import { X } from "lucide-react";
import "./guest-dialog.css";

interface DeleteGuestModalProps {
  isOpen: boolean;
  guestName: string;
  isPending: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteGuestModal({
  isOpen,
  guestName,
  isPending,
  errorMessage,
  onClose,
  onConfirm,
}: DeleteGuestModalProps) {
  if (!isOpen) return null;

  return (
    <div className="guest-dialog-overlay">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-guest-title"
        aria-describedby="delete-guest-description"
        className="guest-dialog"
      >
        <div className="guest-dialog__header">
          <h2
            id="delete-guest-title"
            className="guest-dialog__title"
          >
            Delete Guest
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="guest-dialog__close"
          >
            <X size={20} />
          </button>
        </div>

        <p
          id="delete-guest-description"
          className="guest-dialog__copy"
        >
          Are you sure you want to delete <strong>{guestName}</strong>? This action cannot be
          undone. Their profile, any profiles merged into it, and associated guest records will
          be permanently deleted. Reservation history will remain without the guest's name or notes.
        </p>

        {errorMessage && (
          <p
            role="alert"
            className="guest-dialog__error"
          >
            {errorMessage}
          </p>
        )}

        <div className="guest-dialog__actions">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="guest-dialog__button"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="guest-dialog__button guest-dialog__button--danger"
          >
            {isPending ? "Deleting..." : "Delete Guest"}
          </button>
        </div>
      </div>
    </div>
  );
}
