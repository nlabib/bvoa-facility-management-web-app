import { useState } from "react";
import { X } from "lucide-react";
import { useCreateGuest } from "../../hooks/useGuests";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function CreateGuestModal({ isOpen, onClose }: Props) {
  const [name, setName] = useState("");
  const createGuest = useCreateGuest();

  if (!isOpen) return null;

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!name.trim()) return;

    try {
      await createGuest.mutateAsync(name.trim());
      setName("");
      onClose();
    } catch {
      // Error is displayed below.
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-guest-title"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <h2 id="create-guest-title" className="text-xl font-semibold">
            Create Guest
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="guest-name" className="mb-2 block text-sm font-medium">
            Guest Name
          </label>

          <input
            id="guest-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter guest name"
            required
            className="mb-6 h-10 w-full rounded-md border px-3"
          />

          {createGuest.isError && (
            <p className="mb-4 text-sm text-red-600">
              Failed to create guest.
            </p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-md border px-4 py-2 text-sm"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={createGuest.isPending}
              className="cursor-pointer rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {createGuest.isPending ? "Creating..." : "Create Guest"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}