import { useState } from "react";
import type { Reservation, ReservationInput } from "../../api/reservationApi";

interface Props {
  reservation: Reservation;
  onSubmit: (input: Pick<ReservationInput, "lateArrivalReason">) => void;
}

export function GuestListEntryEditor({ reservation, onSubmit }: Props) {
  const [lateReason, setLateReason] = useState(reservation.lateArrivalReason ?? "");

  return <form className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3" onSubmit={(event) => {
    event.preventDefault();
    onSubmit({ lateArrivalReason: lateReason });
  }}>
    <label className="flex flex-col text-sm">Approved late arrival
      <select value={lateReason} onChange={(event) => setLateReason(event.target.value)} className="rounded border p-2">
        <option value="">None</option><option value="EDUCATION">Education</option><option value="RELIGION">Religion</option><option value="WORK">Work</option>
      </select>
    </label>
    <button className="rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700">Save changes</button>
  </form>;
}
