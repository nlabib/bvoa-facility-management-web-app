import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  createReservation,
  getReservations,
  updateReservation,
  updateReservationStatus,
} from "../api/reservationApi";
import type { Reservation, ReservationInput } from "../api/reservationApi";
import { createGuest } from "../api/guestApi";
import { useGuestSearch } from "../hooks/useGuests";

const today = new Date().toISOString().slice(0, 10);
const programs = ["EMERGENCY_SHELTER", "COMMUNITY_IMPACT", "COUNTY_INITIATIVE"];
const terminalStatuses = ["NO_SHOW", "CANCELLED_EARLY", "CANCELLED_LATE", "LEFT_EARLY", "LEFT_LATE"];

function displayDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${month}-${day}-${year}`;
}

function EditGuestListEntry({ reservation, onSubmit }: {
  reservation: Reservation;
  onSubmit: (input: ReservationInput) => void;
}) {
  const [name, setName] = useState(reservation.requestedName);
  const [program, setProgram] = useState(reservation.programCode);
  const [lateReason, setLateReason] = useState(reservation.lateArrivalReason ?? "");
  const [notes, setNotes] = useState(reservation.notes ?? "");
  return <form className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3" onSubmit={(event) => {
    event.preventDefault();
    onSubmit({ requestedName: name, programCode: program, lateArrivalReason: lateReason, notes });
  }}>
    <label className="flex flex-col text-sm">List name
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
    <button className="rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700">Save changes</button>
  </form>;
}

function SearchAndAdd({ onAddExisting, onCreate }: {
  onAddExisting: (id: number, name: string) => void;
  onCreate: (name: string) => void;
}) {
  const [term, setTerm] = useState("");
  const result = useGuestSearch(term.trim(), term.trim().length > 0);
  const cleanName = term.trim();
  return <section className="rounded border bg-white p-4">
    <h2 className="font-semibold">Find or add a guest</h2>
    <p className="mt-1 text-sm text-gray-600">Search profiles by name, then add the selected profile to this date’s guest list.</p>
    <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="First, last, or preferred name" className="mt-3 w-full rounded border p-2" />
    {cleanName && <div className="mt-2 rounded border bg-white shadow-sm">
      <button type="button" onClick={() => onCreate(cleanName)} className="block w-full border-b px-3 py-2 text-left text-blue-700 hover:bg-blue-50">
        + Create profile and add “{cleanName}”
      </button>
      {result.isLoading && <p className="px-3 py-2 text-sm text-gray-500">Searching profiles…</p>}
      {result.data?.map((guest) => <div key={guest.id} className="flex items-center justify-between px-3 py-2 hover:bg-gray-50">
        <span>{guest.name}</span>
        <button type="button" onClick={() => onAddExisting(guest.id, guest.name)} className="rounded bg-blue-600 px-2 py-1 text-sm text-white hover:bg-blue-700" aria-label={`Add ${guest.name} to guest list`}>+</button>
      </div>)}
      {!result.isLoading && result.data?.length === 0 && <p className="px-3 py-2 text-sm text-gray-500">No matching profiles.</p>}
    </div>}
  </section>;
}

export default function ReservationListPage() {
  const [serviceDate, setServiceDate] = useState(today);
  const [requestedDate, setRequestedDate] = useState(today);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const queryClient = useQueryClient();
  const key = ["reservations", serviceDate];
  const list = useQuery({ queryKey: key, queryFn: () => getReservations(serviceDate) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const create = useMutation({ mutationFn: (input: ReservationInput) => createReservation(serviceDate, input), onSuccess: refresh });
  const edit = useMutation({ mutationFn: ({ id, input }: { id: number; input: ReservationInput }) => updateReservation(id, input), onSuccess: () => { setEditing(null); refresh(); } });
  const status = useMutation({ mutationFn: ({ id, value }: { id: number; value: string }) => updateReservationStatus(id, value), onSuccess: refresh });

  async function createAndAdd(name: string) {
    const guest = await createGuest(name);
    await create.mutateAsync({ requestedName: guest.name, guestProfileId: guest.id });
  }

  return <main className="w-full p-6">
    <div className="mb-6 flex flex-wrap items-center gap-3"><h1 className="text-2xl font-semibold">Guest List for {displayDate(serviceDate)}</h1>
      <button type="button" onClick={() => window.print()} className="print:hidden rounded border px-3 py-2 text-sm hover:bg-gray-50">Print list</button>
      <label className="print:hidden ml-auto flex items-center gap-2 text-sm">Date
        <input aria-label="Guest list date" type="date" value={requestedDate} onChange={(event) => setRequestedDate(event.target.value)} className="rounded border p-2" />
      </label>
      <button type="button" onClick={() => setServiceDate(requestedDate)} className="print:hidden rounded bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700">Go</button>
    </div>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(19rem,1fr)]">
      <section className="min-w-0">
        {list.isLoading && <p>Loading guest list…</p>}
        {list.isError && <p className="text-red-600">Could not load the guest list.</p>}
        {!list.isLoading && !list.isError && <div className="overflow-x-auto rounded border bg-white"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-gray-100 text-gray-700"><tr>
          <th className="p-3">Name</th><th className="p-3">Info</th><th className="p-3">Bin</th><th className="p-3">Status</th><th className="p-3">Event attendance</th><th className="p-3">Notes</th><th className="p-3">Update</th>
        </tr></thead><tbody>{list.data?.map((reservation) => <>
          <tr key={reservation.reservationId} className="border-t align-top">
            <td className="p-3"><button type="button" onClick={() => setExpanded(expanded === reservation.reservationId ? null : reservation.reservationId)} className="font-medium text-blue-700 hover:underline">{reservation.requestedName}</button></td>
            <td className="p-3 text-gray-600">{reservation.programCode}{reservation.lateArrivalReason ? ` · ${reservation.lateArrivalReason}` : ""}</td>
            <td className="p-3 text-gray-600">Unassigned</td>
            <td className="p-3"><select value={reservation.status} onChange={(event) => status.mutate({ id: reservation.reservationId, value: event.target.value })} className="rounded border p-1"><option value={reservation.status}>{reservation.status}</option>{terminalStatuses.filter((value) => value !== reservation.status).map((value) => <option key={value} value={value}>{value}</option>)}</select></td>
            <td className="p-3"><button disabled title="Event attendance has not been implemented" className="rounded border px-2 py-1 text-gray-400">View</button></td>
            <td className="max-w-48 p-3 text-gray-600">{reservation.notes || "—"}</td>
            <td className="p-3"><button type="button" onClick={() => status.mutate({ id: reservation.reservationId, value: "CANCELLED_EARLY" })} className="rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50">Remove</button></td>
          </tr>
          {expanded === reservation.reservationId && <tr key={`${reservation.reservationId}-actions`} className="border-t bg-slate-50"><td colSpan={7} className="p-3"><div className="flex flex-wrap gap-2">
            {reservation.listedGuestId ? <Link to="/guests/$guestId" params={{ guestId: String(reservation.listedGuestId) }} className="rounded border bg-white px-2 py-1">Guest profile</Link> : <button disabled className="rounded border bg-white px-2 py-1 text-gray-400">Guest profile</button>}
            <button disabled title="Suspensions need a guest-discipline service" className="rounded border bg-white px-2 py-1 text-gray-400">Apply suspension</button>
            <button disabled title="Verification letters are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Third party verification</button>
            <button disabled title="Emergency contacts are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Emergency contacts</button>
            <button disabled title="Intake surveys are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Intake survey ✕</button>
            <button disabled title="Profile merging is out of scope" className="rounded border bg-white px-2 py-1 text-gray-400">Merge</button>
            <button disabled title="Profiles should be archived through an audited workflow" className="rounded border bg-white px-2 py-1 text-gray-400">Archive</button>
            <button type="button" onClick={() => setEditing(editing === reservation.reservationId ? null : reservation.reservationId)} className="rounded border bg-white px-2 py-1">Edit list entry</button>
          </div>{editing === reservation.reservationId && <EditGuestListEntry reservation={reservation} onSubmit={(input) => edit.mutate({ id: reservation.reservationId, input })} />}
          <p className="mt-3 text-xs text-gray-500">Check-in confirmations: {reservation.confirmationCount}/2{reservation.checkedInGuestId ? ` · checked-in profile #${reservation.checkedInGuestId}` : ""}</p></td></tr>}
        </>)}</tbody></table></div>}
      </section>
      <aside className="print:hidden"><SearchAndAdd onAddExisting={(id, name) => create.mutate({ requestedName: name, guestProfileId: id })} onCreate={(name) => { void createAndAdd(name); }} />
        {create.isError && <p className="mt-2 text-sm text-red-600">Could not add this guest to the list.</p>}</aside>
    </div>
  </main>;
}
