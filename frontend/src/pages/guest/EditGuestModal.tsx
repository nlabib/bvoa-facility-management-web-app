import { useState } from "react";
import { X } from "lucide-react";
import { useUpdateGuest } from "../../hooks/useGuests";
import type { Guest } from "../../api/guestApi";

interface EditGuestModalProps {
  guest: Guest;
  isOpen: boolean;
  onClose: () => void;
}

const GENDER_OPTIONS = ["Male", "Female", "Non-Binary", "Other", "Prefer not to say"];

/** Today's date in the browser's time zone, formatted for a date input. */
function todayIsoDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function EditGuestModal({
  guest,
  isOpen,
  onClose,
}: EditGuestModalProps) {
  const [form, setForm] = useState({
    firstName: guest.firstName,
    middleName: guest.middleName ?? "",
    lastName: guest.lastName,
    preferredName: guest.preferredName ?? "",
    dateOfBirth: guest.dateOfBirth ?? "",
    gender: guest.gender ?? "",
    disabilityAffectsMovement: guest.disabilityAffectsMovement,
  });
  const updateGuest = useUpdateGuest();

  if (!isOpen) return null;

  const genderOptions =
    guest.gender && !GENDER_OPTIONS.includes(guest.gender)
      ? [guest.gender, ...GENDER_OPTIONS]
      : GENDER_OPTIONS;

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    try {
      await updateGuest.mutateAsync({
        ...guest,
        firstName: form.firstName.trim(),
        middleName: form.middleName.trim() || null,
        lastName: form.lastName.trim(),
        preferredName: form.preferredName.trim() || null,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender || null,
        disabilityAffectsMovement: form.disabilityAffectsMovement,
      });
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
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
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
            <div>
              <label htmlFor="edit-guest-firstName" className="mb-2 block text-sm font-medium">
                First name
              </label>
              <input
                id="edit-guest-firstName"
                type="text"
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                required
                autoFocus
                className="h-10 w-full rounded-md border px-3"
              />
            </div>

            <div>
              <label htmlFor="edit-guest-middleName" className="mb-2 block text-sm font-medium">
                Middle name(s)
              </label>
              <input
                id="edit-guest-middleName"
                type="text"
                value={form.middleName}
                onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                className="h-10 w-full rounded-md border px-3"
              />
            </div>

            <div>
              <label htmlFor="edit-guest-lastName" className="mb-2 block text-sm font-medium">
                Last name
              </label>
              <input
                id="edit-guest-lastName"
                type="text"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="h-10 w-full rounded-md border px-3"
              />
            </div>

            <div>
              <label htmlFor="edit-guest-preferredName" className="mb-2 block text-sm font-medium">
                Preferred name
              </label>
              <input
                id="edit-guest-preferredName"
                type="text"
                value={form.preferredName}
                onChange={(e) => setForm({ ...form, preferredName: e.target.value })}
                className="h-10 w-full rounded-md border px-3"
              />
            </div>

            <div>
              <label htmlFor="edit-guest-dateOfBirth" className="mb-2 block text-sm font-medium">
                Date of birth
              </label>
              <input
                id="edit-guest-dateOfBirth"
                type="date"
                value={form.dateOfBirth}
                max={todayIsoDate()}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="h-10 w-full rounded-md border px-3"
              />
            </div>

            <div>
              <label htmlFor="edit-guest-gender" className="mb-2 block text-sm font-medium">
                Gender
              </label>
              <select
                id="edit-guest-gender"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="h-10 w-full rounded-md border px-3"
              >
                <option value="">Not recorded</option>
                {genderOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-guest-disabilityAffectsMovement" className="mb-2 block text-sm font-medium">
                Disability affects movement
              </label>
              <select
                id="edit-guest-disabilityAffectsMovement"
                value={form.disabilityAffectsMovement ? "Yes" : "No"}
                onChange={(e) =>
                  setForm({ ...form, disabilityAffectsMovement: e.target.value === "Yes" })
                }
                className="h-10 w-full rounded-md border px-3"
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
              </select>
            </div>
          </div>

          {updateGuest.isError && (
            <p role="alert" className="mb-4 mt-4 text-sm text-red-600">
              Failed to update guest. Please try again.
            </p>
          )}

          <div className="mt-6 flex justify-end gap-3">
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
              disabled={updateGuest.isPending || !form.firstName.trim()}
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
