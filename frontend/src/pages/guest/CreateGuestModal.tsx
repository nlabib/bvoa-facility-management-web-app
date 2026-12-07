import { useState } from "react";
import { X } from "lucide-react";
import { useCreateGuest } from "../../features/guests/useGuests";
import { genderOptions, otherGenderOption, submittedGender } from "../../lib/gender";
import "./guest-dialog.css";

interface Props {
  onClose: () => void;
}

export default function CreateGuestModal({ onClose }: Props) {
  const [firstName, setFirstName] = useState("");
  const [preferredName, setPreferredName] = useState("");
  const [middleNames, setMiddleNames] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState("");
  const [customGender, setCustomGender] = useState("");
  const createGuest = useCreateGuest();

  function resetForm() {
    setFirstName("");
    setPreferredName("");
    setMiddleNames("");
    setLastName("");
    setGender("");
    setCustomGender("");
    createGuest.reset();
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!firstName.trim()) return;
    const resolvedGender = submittedGender(gender, customGender);
    if (gender === otherGenderOption && !resolvedGender) return;

    try {
      await createGuest.mutateAsync({
        firstName: firstName.trim(),
        preferredName: preferredName.trim() || null,
        middleNames: middleNames.trim() || null,
        lastName: lastName.trim(),
        gender: resolvedGender,
      });
      handleClose();
    } catch {
      // Error is displayed below.
    }
  }

  return (
    <div className="guest-dialog-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-guest-title"
        className="guest-dialog"
      >
        <div className="guest-dialog__header">
          <h2
            id="create-guest-title"
            className="guest-dialog__title"
          >
            Create Guest
          </h2>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="guest-dialog__close"
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="guest-dialog__form"
        >
          <label
            htmlFor="guest-first-name"
            className="guest-dialog__label"
          >
            First name
          </label>

          <input
            id="guest-first-name"
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="Enter first name"
            required
            className="guest-dialog__input"
          />

          <label
            htmlFor="guest-preferred-name"
            className="guest-dialog__label"
          >
            Preferred name <span className="guest-dialog__optional">(optional)</span>
          </label>

          <input
            id="guest-preferred-name"
            type="text"
            value={preferredName}
            onChange={(e) => setPreferredName(e.target.value)}
            placeholder="Enter preferred name"
            className="guest-dialog__input"
          />

          <label
            htmlFor="guest-middle-names"
            className="guest-dialog__label"
          >
            Middle name(s) <span className="guest-dialog__optional">(optional)</span>
          </label>

          <input
            id="guest-middle-names"
            type="text"
            value={middleNames}
            onChange={(e) => setMiddleNames(e.target.value)}
            placeholder="Enter middle name(s)"
            className="guest-dialog__input"
          />

          <label
            htmlFor="guest-last-name"
            className="guest-dialog__label"
          >
            Last name
          </label>

          <input
            id="guest-last-name"
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Enter last name"
            className="guest-dialog__input"
          />

          <label
            htmlFor="guest-gender"
            className="guest-dialog__label"
          >
            Gender
          </label>
          <select
            id="guest-gender"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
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
          {gender === otherGenderOption && (
            <>
              <label
                htmlFor="guest-custom-gender"
                className="guest-dialog__label"
              >
                Another identity not listed
              </label>
              <input
                id="guest-custom-gender"
                value={customGender}
                onChange={(e) => setCustomGender(e.target.value)}
                required
                maxLength={50}
                className="guest-dialog__input"
              />
            </>
          )}

          {createGuest.isError && <p className="guest-dialog__error">Failed to create guest.</p>}

          <div className="guest-dialog__actions">
            <button
              type="button"
              onClick={handleClose}
              className="guest-dialog__button"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={createGuest.isPending}
              className="guest-dialog__button guest-dialog__button--primary"
            >
              {createGuest.isPending ? "Creating..." : "Create Guest"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
