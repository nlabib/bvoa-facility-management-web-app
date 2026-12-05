import { useState } from "react";
import { X } from "lucide-react";
import { useUpdateGuest } from "../../features/guests/useGuests";
import type { Guest } from "../../features/guests/guestApi";
import { genderOptions, otherGenderOption, splitGender, submittedGender } from "../../lib/gender";
import "./guest-dialog.css";

interface EditGuestModalProps {
  guest: Guest;
  isOpen: boolean;
  onClose: () => void;
}

export default function EditGuestModal({ guest, isOpen, onClose }: EditGuestModalProps) {
  const updateGuest = useUpdateGuest();
  const [disabilityAffectsMovement, setDisabilityAffectsMovement] = useState(
    guest.disabilityAffectsMovement,
  );
  const initialGender = splitGender(guest.gender);
  const [gender, setGender] = useState(initialGender.selection);
  const [customGender, setCustomGender] = useState(initialGender.customGender);

  if (!isOpen) return null;

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);

    try {
      await updateGuest.mutateAsync({
        id: guest.id,
        guest: {
          firstName: String(fields.get("firstName") ?? "").trim(),
          preferredName: String(fields.get("preferredName") ?? "").trim() || null,
          middleNames: String(fields.get("middleNames") ?? "").trim() || null,
          lastName: String(fields.get("lastName") ?? "").trim(),
          dateOfBirth: String(fields.get("dateOfBirth") ?? "") || null,
          gender: submittedGender(gender, customGender),
          disabilityAffectsMovement,
          mobilityDisabilityDetails: disabilityAffectsMovement
            ? String(fields.get("mobilityDisabilityDetails") ?? "").trim() || null
            : null,
          profilePhotoUrl: String(fields.get("profilePhotoUrl") ?? "").trim() || null,
        },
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
    <div className="guest-dialog-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-guest-title"
        className="guest-dialog guest-dialog--wide"
      >
        <div className="guest-dialog__header">
          <h2
            id="edit-guest-title"
            className="guest-dialog__title"
          >
            Edit Guest
          </h2>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            disabled={updateGuest.isPending}
            className="guest-dialog__close"
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="guest-dialog__form"
        >
          <div className="guest-dialog__grid">
            <label className="guest-dialog__label">
              First name
              <input
                name="firstName"
                required
                autoFocus
                defaultValue={guest.firstName ?? ""}
                className="guest-dialog__input"
              />
            </label>
            <label className="guest-dialog__label">
              Preferred name
              <input
                name="preferredName"
                defaultValue={guest.preferredName ?? ""}
                placeholder="Optional"
                className="guest-dialog__input"
              />
            </label>
            <label className="guest-dialog__label">
              Middle name(s)
              <input
                name="middleNames"
                defaultValue={guest.middleNames ?? ""}
                placeholder="Optional"
                className="guest-dialog__input"
              />
            </label>
            <label className="guest-dialog__label">
              Last name
              <input
                name="lastName"
                defaultValue={guest.lastName ?? ""}
                className="guest-dialog__input"
              />
            </label>
            <label className="guest-dialog__label">
              Date of birth
              <input
                name="dateOfBirth"
                type="date"
                defaultValue={guest.dateOfBirth ?? ""}
                className="guest-dialog__input"
              />
            </label>
            <label className="guest-dialog__label">
              Gender
              <select
                name="gender"
                value={gender}
                onChange={(event) => setGender(event.target.value)}
                className="guest-dialog__select"
              >
                <option value="">Not recorded</option>
                {genderOptions.map((option) => (
                  <option
                    key={option}
                    value={option}
                  >
                    {option}
                  </option>
                ))}
                <option value={otherGenderOption}>Another identity not listed</option>
              </select>
            </label>
            {gender === otherGenderOption && (
              <label className="guest-dialog__label guest-dialog__grid-span">
                Another identity not listed
                <input
                  value={customGender}
                  onChange={(event) => setCustomGender(event.target.value)}
                  required
                  maxLength={50}
                  className="guest-dialog__input"
                />
              </label>
            )}
            <label className="guest-dialog__label">
              Disability affects movement
              <select
                name="disabilityAffectsMovement"
                value={disabilityAffectsMovement ? "yes" : "no"}
                onChange={(event) => setDisabilityAffectsMovement(event.target.value === "yes")}
                className="guest-dialog__select"
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </label>
            {disabilityAffectsMovement && (
              <label className="guest-dialog__label guest-dialog__grid-span">
                Movement-affecting disability details
                <textarea
                  name="mobilityDisabilityDetails"
                  defaultValue={guest.mobilityDisabilityDetails ?? ""}
                  rows={3}
                  placeholder="Describe any movement-affecting disability or accommodation needs"
                  className="guest-dialog__textarea"
                />
              </label>
            )}
            <label className="guest-dialog__label guest-dialog__grid-span">
              Profile photo URL
              <input
                name="profilePhotoUrl"
                type="url"
                defaultValue={guest.profilePhotoUrl ?? ""}
                placeholder="https://example.org/photo.jpg"
                className="guest-dialog__input"
              />
            </label>
          </div>

          {updateGuest.isError && (
            <p
              role="alert"
              className="guest-dialog__error"
            >
              Failed to update guest. Please try again.
            </p>
          )}

          <div className="guest-dialog__actions">
            <button
              type="button"
              onClick={handleClose}
              disabled={updateGuest.isPending}
              className="guest-dialog__button"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={updateGuest.isPending}
              className="guest-dialog__button guest-dialog__button--primary"
            >
              {updateGuest.isPending ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
