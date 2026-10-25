import { X } from "lucide-react";

interface DeleteGuestModalProps {
  isOpen: boolean;
  guestName: string;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeleteGuestModal({
  isOpen,
  guestName,
  onClose,
  onConfirm,
}: DeleteGuestModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-guest-title"
        aria-describedby="delete-guest-description"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="delete-guest-title"
            className="text-xl font-semibold text-gray-900"
          >
            Delete Guest
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer text-gray-500 hover:text-gray-900"
          >
            <X size={20} />
          </button>
        </div>

        <p
          id="delete-guest-description"
          className="mb-6 text-sm text-gray-600"
        >
          Are you sure you want to delete{" "}
          <span className="font-semibold">{guestName}</span>?
          This action cannot be undone once deletion is implemented.
        </p>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700"
          >
            Delete Guest
          </button>
        </div>
      </div>
    </div>
  );
}