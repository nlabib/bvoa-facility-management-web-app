import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createReservation,
  getReservations,
  updateReservation,
  updateReservationStatus,
} from "../api/reservationApi";
import type { Reservation, ReservationInput } from "../api/reservationApi";

const today = new Date().toISOString().slice(0, 10);
const programs = ["EMERGENCY_SHELTER", "COMMUNITY_IMPACT", "COUNTY_INITIATIVE"];

function ReservationForm({ initial, submitLabel, onSubmit }: {
  initial?: Reservation;
  submitLabel: string;
  onSubmit: (input: ReservationInput) => void;
}) {
  const [name, setName] = useState(initial?.requestedName ?? "");
  const [program, setProgram] = useState(initial?.programCode ?? "EMERGENCY_SHELTER");
  const [lateReason, setLateReason] = useState(initial?.lateArrivalReason ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  return <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
    event.preventDefault();
    onSubmit({ requestedName: name, programCode: program, lateArrivalReason: lateReason, notes });
  }}>
    <label className="flex flex-col text-sm">Name
      <input required value={name} onChange={(event) => setName(event.target.value)} className="rounded border p-2" />
    </label>
    <label className="flex flex-col text-sm">Program
      <select value={program} onChange={(event) => setProgram(event.target.value)} className="rounded border p-2">
        {programs.map((value) => <option key={value}>{value}</option>)}
      </select>
    </label>
    <label className="flex flex-col text-sm">Approved late arrival
      <select value={lateReason} onChange={(event) => setLateReason(event.target.value)} className="rounded border p-2">
        <option value="">None</option><option>EDUCATION</option><option>RELIGION</option><option>WORK</option>
      </select>
    </label>
    <label className="flex flex-col text-sm">Note
      <input value={notes} onChange={(event) => setNotes(event.target.value)} className="rounded border p-2" />
    </label>
    <button className="rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700">{submitLabel}</button>
  </form>;
}

export default function ReservationListPage() {
  const [serviceDate, setServiceDate] = useState(today);
  const [editing, setEditing] = useState<number | null>(null);
  const queryClient = useQueryClient();
  const key = ["reservations", serviceDate];
  const list = useQuery({ queryKey: key, queryFn: () => getReservations(serviceDate) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const create = useMutation({ mutationFn: (input: ReservationInput) => createReservation(serviceDate, input), onSuccess: refresh });
  const edit = useMutation({ mutationFn: ({ id, input }: { id: number; input: ReservationInput }) => updateReservation(id, input), onSuccess: () => { setEditing(null); refresh(); } });
  const status = useMutation({ mutationFn: ({ id, value }: { id: number; value: string }) => updateReservationStatus(id, value), onSuccess: refresh });

  return <main className="w-full p-6">
    <div className="mb-6 flex items-center gap-3"><h1 className="text-2xl font-semibold">Nightly reservation list</h1>
      <input aria-label="Service date" type="date" value={serviceDate} onChange={(event) => setServiceDate(event.target.value)} className="rounded border p-2" />
    </div>
    <section className="mb-8 rounded border p-4"><h2 className="mb-3 font-medium">Add call-in</h2>
      <ReservationForm submitLabel="Add as Called-in" onSubmit={(input) => create.mutate(input)} />
      {create.isError && <p className="mt-2 text-sm text-red-600">Could not add this call-in.</p>}
    </section>
    {list.isLoading && <p>Loading reservations…</p>}
    {list.isError && <p className="text-red-600">Could not load the nightly list.</p>}
    <div className="space-y-3">{list.data?.map((reservation) => <article key={reservation.reservationId} className="rounded border p-4">
      {editing === reservation.reservationId ? <ReservationForm initial={reservation} submitLabel="Save" onSubmit={(input) => edit.mutate({ id: reservation.reservationId, input })} /> : <>
        <div className="flex flex-wrap items-center justify-between gap-2"><div><strong>{reservation.requestedName}</strong> <span className="ml-2 rounded bg-blue-100 px-2 py-1 text-sm">{reservation.status}</span>
          <span className="ml-2 text-sm text-gray-600">{reservation.programCode}{reservation.lateArrivalReason ? ` · late: ${reservation.lateArrivalReason}` : ""}</span></div>
          <div className="flex gap-2"><button onClick={() => setEditing(reservation.reservationId)} className="rounded border px-2 py-1">Edit</button>
          <select aria-label={`Change status for ${reservation.requestedName}`} defaultValue="" onChange={(event) => {
            if (event.target.value) status.mutate({ id: reservation.reservationId, value: event.target.value });
          }} className="rounded border px-2 py-1">
            <option value="" disabled>Change outcome…</option>
            <option value="NO_SHOW">No-show</option><option value="CANCELLED_EARLY">Cancelled early</option>
            <option value="CANCELLED_LATE">Cancelled late</option><option value="LEFT_EARLY">Left early</option>
            <option value="LEFT_LATE">Left late</option>
          </select></div></div>
        {reservation.notes && <p className="mt-2 text-sm text-gray-700">{reservation.notes}</p>}
        <p className="mt-2 text-sm text-gray-500">Check-in confirmations: {reservation.confirmationCount}/2{reservation.checkedInGuestId ? ` · guest profile #${reservation.checkedInGuestId}` : ""}</p>
      </>}
    </article>)}</div>
  </main>;
}
