import { useState } from "react";
import type { ReactNode } from "react";
import type { Reservation, ReservationInput } from "../../api/reservationApi";

interface Props {
  reservation: Reservation;
  onSubmit: (input: Pick<ReservationInput, "lateArrivalReason">) => void;
  trailingAction?: ReactNode;
}

export function GuestListEntryEditor({ reservation, onSubmit, trailingAction }: Props) {
  const [lateReason, setLateReason] = useState(reservation.lateArrivalReason ?? "");

  return (
    <form
      className="guest-list-entry-editor__form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({ lateArrivalReason: lateReason });
      }}
    >
      <label className="guest-list-entry-editor__label">
        Approved late arrival
        <select
          value={lateReason}
          onChange={(event) => setLateReason(event.target.value)}
          className="guest-list-entry-editor__select"
        >
          <option value="">None</option>
          <option value="EDUCATION">Education</option>
          <option value="RELIGION">Religion</option>
          <option value="WORK">Work</option>
        </select>
      </label>
      <button className="guest-list-entry-editor__save">Save changes</button>
      {trailingAction}
    </form>
  );
}
