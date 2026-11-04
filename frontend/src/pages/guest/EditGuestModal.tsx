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
  const updateGuest = useUpdateGuest();
  const [disabilityAffectsMovement, setDisabilityAffectsMovement] = useState(guest.disabilityAffectsMovement);

  if (!isOpen) return null;

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);

    try {
      await updateGuest.mutateAsync({ id: guest.id, guest: {
        firstName: String(fields.get("firstName") ?? "").trim(),
        preferredName: String(fields.get("preferredName") ?? "").trim() || null,
        middleNames: String(fields.get("middleNames") ?? "").trim() || null,
        lastName: String(fields.get("lastName") ?? "").trim(),
        dateOfBirth: String(fields.get("dateOfBirth") ?? "") || null,
        gender: String(fields.get("gender") ?? "") || null,
        disabilityAffectsMovement,
        mobilityDisabilityDetails: disabilityAffectsMovement
          ? String(fields.get("mobilityDisabilityDetails") ?? "").trim() || null
          : null,
        profilePhotoUrl: String(fields.get("profilePhotoUrl") ?? "").trim() || null,
      }});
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
        className="w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl"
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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="text-sm font-medium">First name
              <input name="firstName" required autoFocus defaultValue={guest.firstName ?? ""} className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
            </label>
            <label className="text-sm font-medium">Preferred name
              <input name="preferredName" defaultValue={guest.preferredName ?? ""} placeholder="Optional" className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
            </label>
            <label className="text-sm font-medium">Middle name(s)
              <input name="middleNames" defaultValue={guest.middleNames ?? ""} placeholder="Optional" className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
            </label>
            <label className="text-sm font-medium">Last name
              <input name="lastName" defaultValue={guest.lastName ?? ""} className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
            </label>
            <label className="text-sm font-medium">Date of birth
              <input name="dateOfBirth" type="date" defaultValue={guest.dateOfBirth ?? ""} className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
            </label>
            <label className="text-sm font-medium">Gender
              <select name="gender" defaultValue={guest.gender ?? ""} className="mt-1 h-10 w-full rounded-md border bg-white px-3 font-normal">
                <option value="">Not recorded</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
                <option value="Self-described">Self-described</option>
              </select>
            </label>
            <label className="text-sm font-medium">Disability affects movement
              <select name="disabilityAffectsMovement" value={disabilityAffectsMovement ? "yes" : "no"} onChange={(event) => setDisabilityAffectsMovement(event.target.value === "yes")} className="mt-1 h-10 w-full rounded-md border bg-white px-3 font-normal">
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </label>
            {disabilityAffectsMovement && <label className="text-sm font-medium md:col-span-2">Movement-affecting disability details
              <textarea name="mobilityDisabilityDetails" defaultValue={guest.mobilityDisabilityDetails ?? ""} rows={3} placeholder="Describe any movement-affecting disability or accommodation needs" className="mt-1 w-full rounded-md border px-3 py-2 font-normal" />
            </label>}
            <label className="text-sm font-medium md:col-span-2">Profile photo URL
              <input name="profilePhotoUrl" type="url" defaultValue={guest.profilePhotoUrl ?? ""} placeholder="https://example.org/photo.jpg" className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
            </label>
          </div>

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
              disabled={updateGuest.isPending}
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
