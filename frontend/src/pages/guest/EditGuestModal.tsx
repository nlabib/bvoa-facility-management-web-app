import { useState } from "react";
import { X } from "lucide-react";
import { useUpdateGuest } from "../../hooks/useGuests";
import type { Guest } from "../../api/guestApi";

interface EditGuestModalProps {
  guest: Guest;
  isOpen: boolean;
  onClose: () => void;
}

export default function EditGuestModal({
  guest,
  isOpen,
  onClose,
}: EditGuestModalProps) {
  const [name, setName] = useState(guest.name);
  const updateGuest = useUpdateGuest();

  if (!isOpen) return null;

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const updatedName = name.trim();
    if (!updatedName) return;

    try {
      await updateGuest.mutateAsync({ ...guest, name: updatedName });
      onClose();
    } catch {
      // The update error is displayed in the modal.
    }
  }

  function handleClose() {
    if (updateGuest.isPending) return;
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-guest-title"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <h2 id="edit-guest-title" className="text-xl font-semibold">
            Edit Guest
          </h2>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            disabled={updateGuest.isPending}
            className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="edit-guest-name" className="mb-2 block text-sm font-medium">
            Guest Name
          </label>

          <input
            id="edit-guest-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
            className="mb-6 h-10 w-full rounded-md border px-3"
          />

          {updateGuest.isError && (
            <p role="alert" className="mb-4 text-sm text-red-600">
              Failed to update guest. Please try again.
            </p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={updateGuest.isPending}
              className="cursor-pointer rounded-md border px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={updateGuest.isPending || !name.trim()}
              className="cursor-pointer rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updateGuest.isPending ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
