import { useState } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";

import { useDeleteGuest, useGuest } from "../../hooks/useGuests";
import DeleteGuestModal from "./DeleteGuestModal";
import EditGuestModal from "./EditGuestModal";

export default function GuestProfilePage() {
  const navigate = useNavigate();

  const { guestId } = useParams({
    from: "/main/guests/$guestId",
  });

  const id = Number(guestId);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const deleteGuest = useDeleteGuest();

  const {
    data: guest,
    isLoading,
    isError,
  } = useGuest(id);

  function openDeleteConfirmation() {
    deleteGuest.reset();
    setShowDeleteConfirm(true);
  }

  async function handleDelete() {
    try {
      await deleteGuest.mutateAsync(id);
      setShowDeleteConfirm(false);
      await navigate({ to: "/guests" });
    } catch {
      // The confirmation modal displays the mutation error.
    }
  }

  if (isLoading) {
    return (
      <div className="w-full p-6">
        <p className="text-gray-500">Loading guest...</p>
      </div>
    );
  }

  if (isError || !guest) {
    return (
      <div className="w-full p-6">
        <p className="text-red-500">Guest not found.</p>

        <button
          type="button"
          onClick={() => navigate({ to: "/guests" })}
          className="mt-4 cursor-pointer text-blue-600 hover:underline"
        >
          Back to Guests
        </button>
      </div>
    );
  }

  return (
    <div className="w-full p-6">
      {/* Back button */}
      <button
        type="button"
        onClick={() => navigate({ to: "/guests" })}
        className="mb-6 flex cursor-pointer items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft size={18} />
        Back to Guests
      </button>

      {/* Profile header */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">
            {guest.name}
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Guest ID: {guest.id}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowEditModal(true)}
            className="flex cursor-pointer items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
          >
            <Pencil size={18} />
            Edit Guest
          </button>

          <button
            type="button"
            onClick={openDeleteConfirmation}
            className="flex cursor-pointer items-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700"
          >
            <Trash2 size={18} />
            Delete Guest
          </button>
        </div>
      </div>

      {/* Guest information */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-6 text-lg font-semibold text-gray-900">
          Guest Information
        </h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <p className="mb-1 text-sm text-gray-500">
              Full Name
            </p>

            <p className="font-medium text-gray-900">
              {guest.name}
            </p>
          </div>

          <div>
            <p className="mb-1 text-sm text-gray-500">
              Guest ID
            </p>

            <p className="font-medium text-gray-900">
              {guest.id}
            </p>
          </div>
        </div>
      </div>

      <EditGuestModal
        key={guest.id}
        guest={guest}
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
      />

      {/* Shared delete confirmation modal */}
      <DeleteGuestModal
        isOpen={showDeleteConfirm}
        guestName={guest.name}
        isPending={deleteGuest.isPending}
        errorMessage={deleteGuest.isError ? "Failed to delete guest. Please try again." : null}
        onClose={() => {
          if (deleteGuest.isPending) return;
          setShowDeleteConfirm(false);
          deleteGuest.reset();
        }}
        onConfirm={handleDelete}
      />
    </div>
  );
}