import GuestSuspensionsPanel from "./GuestSuspensionsPanel";
import "./guest-suspension-dialog.css";

export default function GuestSuspensionDialog({
  guestId,
  name,
  onClose,
}: {
  guestId: number;
  name: string;
  onClose: () => void;
}) {
  return (
    <div
      className="ui-dialog-backdrop ui-dialog-backdrop--subtle"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-suspension-dialog-title"
    >
      <section className="ui-card guest-suspension-dialog">
        <div className="guest-suspension-dialog__header">
          <h2 id="guest-suspension-dialog-title">Suspensions: {name}</h2>
          <button
            type="button"
            className="ui-compact-button"
            onClick={onClose}
          >
            Close
          </button>
        </div>
        <GuestSuspensionsPanel guestId={guestId} />
      </section>
    </div>
  );
}
