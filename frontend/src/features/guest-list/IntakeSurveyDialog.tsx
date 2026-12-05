import { useEffect } from "react";
import { X } from "lucide-react";

import GuestSurveyPanel from "../../pages/guest/GuestSurveyPanel";
import "../../pages/guest/guest-dialog.css";

interface Props {
  guestId: number;
  guestName: string;
  onClose: () => void;
}

/**
 * Administers the intake survey from the Guest List without leaving the page
 * (issue #126). Closes once the responses are saved, and the list's button
 * then shows the survey as done.
 */
export function IntakeSurveyDialog({ guestId, guestName, onClose }: Props) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="guest-dialog-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-list-survey-title"
        className="guest-dialog guest-list-survey-dialog"
      >
        <div className="guest-dialog__header">
          <h2
            id="guest-list-survey-title"
            className="guest-dialog__title"
          >
            Intake survey: {guestName}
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
        <div className="guest-list-survey-dialog__body">
          <GuestSurveyPanel
            guestId={guestId}
            onSaved={onClose}
          />
        </div>
      </div>
    </div>
  );
}
