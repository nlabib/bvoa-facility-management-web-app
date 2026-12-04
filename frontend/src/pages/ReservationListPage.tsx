export { default } from "../features/guest-list/GuestListPage";

/* Legacy implementation retained below temporarily for patch-safe replacement.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  createReservation,
  getStorageBins,
  getReservations,
  removeFromGuestList,
  updateReservation,
  updateReservationBin,
  updateReservationStatus,
} from "../api/reservationApi";
import type { Reservation, ReservationInput } from "../api/reservationApi";
import { createGuest, GUEST_SEARCH_RESULT_LIMIT } from "../features/guests/guestApi";
import { useGuestSearch } from "../features/guests/useGuests";

const today = new Date().toISOString().slice(0, 10);
const programs = ["EMERGENCY_SHELTER", "COMMUNITY_IMPACT", "COUNTY_INITIATIVE"];
const terminalStatuses = ["NO_SHOW", "CANCELLED_EARLY", "CANCELLED_LATE", "LEFT_EARLY", "LEFT_LATE"];
const selectableStatuses = ["CALLED_IN", "CHECKED_IN", "OVERFLOW", ...terminalStatuses];
const binClearingStatuses = new Set(["CALLED_IN", "NO_SHOW", "CANCELLED_EARLY", "CANCELLED_LATE"]);

function displayDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${month}-${day}-${year}`;
}

function EditGuestListEntry({ reservation, onSubmit }: {
  reservation: Reservation;
  onSubmit: (input: Pick<ReservationInput, "programCode" | "lateArrivalReason">) => void;
}) {
  const [program, setProgram] = useState(reservation.programCode);
  const [lateReason, setLateReason] = useState(reservation.lateArrivalReason ?? "");
  return <form className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3" onSubmit={(event) => {
    event.preventDefault();
    onSubmit({ programCode: program, lateArrivalReason: lateReason });
  }}>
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
    <button className="rounded bg-blue-600 px-3 py-2 text-white hover:bg-blue-700">Save changes</button>
  </form>;
}

function SearchAndAdd({ onAddExisting, onCreate, listedGuestIds }: {
  onAddExisting: (id: number, name: string) => Promise<void>;
  onCreate: (name: string) => Promise<void>;
  listedGuestIds: Set<number>;
}) {
  const [term, setTerm] = useState("");
  const result = useGuestSearch(term.trim(), term.trim().length > 0);
  const cleanName = term.trim();
  return <section className="rounded border bg-white p-4">
    <h2 className="font-semibold">Find or add a guest</h2>
    <p className="mt-1 text-sm text-gray-600">Search profiles by name, then add the selected profile to this date’s guest list.</p>
    <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="First, last, or preferred name" className="mt-3 w-full rounded border p-2" />
    {cleanName && <div className="mt-2 rounded border bg-white shadow-sm">
      <button type="button" onClick={() => { void onCreate(cleanName).then(() => setTerm("")); }} className="block w-full border-b px-3 py-2 text-left text-blue-700 hover:bg-blue-50">
        + Create profile and add “{cleanName}”
      </button>
      {result.isLoading && <p className="px-3 py-2 text-sm text-gray-500">Searching profiles…</p>}
      {[...(result.data ?? [])].sort((a, b) => Number(listedGuestIds.has(a.id)) - Number(listedGuestIds.has(b.id))).map((guest) => {
        const alreadyListed = listedGuestIds.has(guest.id);
        return <div key={guest.id} className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-gray-50">
          <span>{guest.name}</span>
          <button type="button" disabled={alreadyListed} onClick={() => { void onAddExisting(guest.id, guest.name).then(() => setTerm("")); }} className="rounded bg-blue-600 px-2 py-1 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300" aria-label={`Add ${guest.name} to guest list`}>
            {alreadyListed ? "Already on list" : "+"}
          </button>
        </div>;
      })}
      {!result.isLoading && result.data?.length === 0 && <p className="px-3 py-2 text-sm text-gray-500">No matching profiles.</p>}
      {result.data?.length === GUEST_SEARCH_RESULT_LIMIT && <p className="px-3 py-2 text-sm text-gray-500">Showing the first {GUEST_SEARCH_RESULT_LIMIT} matches. Type more of the name to narrow the list.</p>}
    </div>}
  </section>;
}

export default function ReservationListPage() {
  const [serviceDate, setServiceDate] = useState(today);
  const [requestedDate, setRequestedDate] = useState(today);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [notesFor, setNotesFor] = useState<Reservation | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [removalCandidate, setRemovalCandidate] = useState<Reservation | null>(null);
  const [statusChangeCandidate, setStatusChangeCandidate] = useState<{ reservation: Reservation; status: string } | null>(null);
  const queryClient = useQueryClient();
  const key = ["reservations", serviceDate];
  const list = useQuery({ queryKey: key, queryFn: () => getReservations(serviceDate) });
  const bins = useQuery({ queryKey: ["storage-bins"], queryFn: getStorageBins });
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const create = useMutation({ mutationFn: (input: ReservationInput) => createReservation(serviceDate, input), onSuccess: refresh });
  const edit = useMutation({ mutationFn: ({ id, input }: { id: number; input: ReservationInput }) => updateReservation(id, input), onSuccess: () => { setEditing(null); refresh(); } });
  const status = useMutation({ mutationFn: ({ id, value }: { id: number; value: string }) => updateReservationStatus(id, value), onSuccess: refresh });
  const bin = useMutation({ mutationFn: ({ id, storageBinId }: { id: number; storageBinId: number | null }) => updateReservationBin(id, storageBinId), onSuccess: refresh });
  const remove = useMutation({ mutationFn: removeFromGuestList, onSuccess: refresh });
  const saveNote = useMutation({
    mutationFn: (reservation: Reservation) => updateReservation(reservation.reservationId, {
      requestedName: reservation.requestedName,
      programCode: reservation.programCode,
      lateArrivalReason: reservation.lateArrivalReason ?? "",
      notes: noteDraft,
    }),
    onSuccess: () => { setNotesFor(null); setNoteDraft(""); refresh(); },
  });

  async function createAndAdd(name: string) {
    const guest = await createGuest(name);
    await create.mutateAsync({ requestedName: guest.name, guestProfileId: guest.id });
  }

  function openNotes(reservation: Reservation) {
    setNotesFor(reservation);
    setNoteDraft(reservation.notes ?? "");
  }

  function confirmRemoval() {
    if (removalCandidate) remove.mutate(removalCandidate.reservationId, {
      onSuccess: () => {
        setRemovalCandidate(null);
        setExpanded(null);
        setEditing(null);
        if (notesFor?.reservationId === removalCandidate.reservationId) setNotesFor(null);
      },
    });
  }

  function changeStatus(reservation: Reservation, nextStatus: string) {
    if (binClearingStatuses.has(nextStatus)) {
      setStatusChangeCandidate({ reservation, status: nextStatus });
      return;
    }
    status.mutate({ id: reservation.reservationId, value: nextStatus });
  }

  function confirmStatusChange() {
    if (statusChangeCandidate) status.mutate({
      id: statusChangeCandidate.reservation.reservationId,
      value: statusChangeCandidate.status,
    }, { onSuccess: () => setStatusChangeCandidate(null) });
  }

  const listedGuestIds = new Set((list.data ?? []).flatMap((reservation) =>
    reservation.listedGuestId === null ? [] : [reservation.listedGuestId]));

  return <main className="guest-list-print-root w-full p-6">
    <section className="hidden print:block"><h1 className="mb-4 text-2xl font-semibold">Guest List for {displayDate(serviceDate)}</h1>
      <table className="w-full border-collapse text-left text-sm"><thead><tr><th>Name</th><th>Info</th><th>Bin</th><th>Status</th><th>Notes</th></tr></thead><tbody>{list.data?.map((reservation) => <tr key={reservation.reservationId}><td>{reservation.requestedName}</td><td>{reservation.programCode}{reservation.lateArrivalReason ? ` · ${reservation.lateArrivalReason}` : ""}</td><td>{reservation.assignedBinLabel ?? "Unassigned"}</td><td>{reservation.status}</td><td>{reservation.notes || "—"}</td></tr>)}</tbody></table>
    </section>
    <div className="guest-list-screen mb-6 flex flex-wrap items-center gap-3"><h1 className="text-2xl font-semibold">Guest List for {displayDate(serviceDate)}</h1>
      <button type="button" onClick={() => window.print()} className="print:hidden rounded border px-3 py-2 text-sm hover:bg-gray-50">Print list</button>
      <label className="print:hidden ml-auto flex items-center gap-2 text-sm">Date
        <input aria-label="Guest list date" type="date" value={requestedDate} onChange={(event) => setRequestedDate(event.target.value)} className="rounded border p-2" />
      </label>
      <button type="button" onClick={() => setServiceDate(requestedDate)} className="print:hidden rounded bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700">Go</button>
    </div>
    <div className="guest-list-screen grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(19rem,1fr)]">
      <section className="min-w-0">
        {list.isLoading && <p>Loading guest list…</p>}
        {list.isError && <p className="text-red-600">Could not load the guest list.</p>}
        {!list.isLoading && !list.isError && <div className="overflow-x-auto rounded border bg-white"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-gray-100 text-gray-700"><tr>
          <th className="p-3">Name</th><th className="p-3">Info</th><th className="p-3">Bin</th><th className="p-3">Status</th><th className="p-3">Event attendance</th><th className="p-3">Notes</th><th className="p-3">Update</th>
        </tr></thead><tbody>{list.data?.map((reservation) => <>
          <tr key={reservation.reservationId} className="border-t align-middle">
            <td className="p-3"><button type="button" onClick={() => setExpanded(expanded === reservation.reservationId ? null : reservation.reservationId)} className="font-medium text-blue-700 hover:underline">{reservation.requestedName}</button>{(reservation.status === "CHECKED_IN" || reservation.status === "OVERFLOW") && <p className="mt-1 text-xs text-gray-500">{reservation.confirmationCount === 2 ? "Fully checked-in" : `Check-in confirmation: ${reservation.confirmationCount}/2`}</p>}</td>
            <td className="p-3 text-gray-600">{reservation.programCode}{reservation.lateArrivalReason ? ` · ${reservation.lateArrivalReason}` : ""}</td>
            <td className="p-3"><select value={reservation.assignedBinId ?? (reservation.binSelectionMade ? "unassigned" : "")} disabled={bin.isPending || (reservation.status !== "CHECKED_IN" && reservation.status !== "OVERFLOW" && reservation.status !== "BIN_ASSIGNED")} onChange={(event) => bin.mutate({ id: reservation.reservationId, storageBinId: event.target.value === "unassigned" ? null : Number(event.target.value) })} className="rounded border p-1 disabled:cursor-not-allowed disabled:bg-gray-100" aria-label={`Bin for ${reservation.requestedName}`}>
              <option value="" disabled>Select an option</option>
              <option value="unassigned">Unassigned</option>
              {bins.data?.map((storageBin) => <option key={storageBin.id} value={storageBin.id} disabled={!storageBin.available && storageBin.id !== reservation.assignedBinId}>Bin {storageBin.label}{storageBin.available || storageBin.id === reservation.assignedBinId ? "" : " (unavailable)"}</option>)}
            </select></td>
            <td className="p-3"><select value={reservation.status} onChange={(event) => changeStatus(reservation, event.target.value)} className="rounded border p-1"><option value={reservation.status}>{reservation.status}</option>{selectableStatuses.filter((value) => value !== reservation.status).map((value) => <option key={value} value={value}>{value}</option>)}</select></td>
            <td className="p-3"><button disabled title="Event attendance has not been implemented" className="rounded border px-2 py-1 text-gray-400">View</button></td>
            <td className="p-3"><button type="button" onClick={() => openNotes(reservation)} className="rounded border px-2 py-1 hover:bg-gray-50">{reservation.notes ? "View" : "Add"}</button></td>
            <td className="p-3"><button type="button" onClick={() => setRemovalCandidate(reservation)} className="rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50">Remove</button></td>
          </tr>
          {expanded === reservation.reservationId && <tr key={`${reservation.reservationId}-actions`} className="border-t bg-slate-50"><td colSpan={7} className="p-3"><div className="flex flex-wrap items-center gap-2">
            {reservation.listedGuestId ? <Link to="/guests/$guestId" params={{ guestId: String(reservation.listedGuestId) }} search={{ from: "guest-list" }} className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none">Guest profile</Link> : <button disabled className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none text-gray-400">Guest profile</button>}
            <button disabled title="Suspensions need a guest-discipline service" className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none text-gray-400">Apply suspension</button>
            <button disabled title="Verification letters are not implemented" className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none text-gray-400">Third party verification</button>
            <button disabled title="Emergency contacts are not implemented" className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none text-gray-400">Emergency contacts</button>
            <button disabled title="Intake surveys are not implemented" className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none text-gray-400">Intake survey ✕</button>
            <button disabled title="Profile merging is out of scope" className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none text-gray-400">Merge</button>
            <button disabled title="Open the guest profile to delete this guest" className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none text-gray-400">Delete Guest</button>
            <button type="button" onClick={() => setEditing(editing === reservation.reservationId ? null : reservation.reservationId)} className="inline-flex h-11 items-center justify-center rounded border bg-white px-3 text-center leading-none">Edit list entry</button>
          </div>{editing === reservation.reservationId && <EditGuestListEntry reservation={reservation} onSubmit={(input) => edit.mutate({ id: reservation.reservationId, input: { requestedName: reservation.requestedName, programCode: input.programCode, lateArrivalReason: input.lateArrivalReason, notes: reservation.notes ?? "" } })} />}
          </td></tr>}
        </>)}</tbody></table></div>}
      </section>
      <aside className="print:hidden"><SearchAndAdd listedGuestIds={listedGuestIds} onAddExisting={async (id, name) => { await create.mutateAsync({ requestedName: name, guestProfileId: id }); }} onCreate={createAndAdd} />
        {notesFor && <section className="mt-4 rounded border bg-white p-4"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Notes: {notesFor.requestedName}</h2><button type="button" onClick={() => setNotesFor(null)} className="text-sm text-gray-600 hover:underline">Close</button></div>
          <textarea value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} placeholder="Add a note…" className="mt-3 min-h-28 w-full rounded border p-2" />
          <p className="mt-1 text-xs text-gray-500">Clear the field and save to remove this note.</p>
          <button type="button" disabled={saveNote.isPending} onClick={() => saveNote.mutate(notesFor)} className="mt-3 rounded bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50">{saveNote.isPending ? "Saving…" : "Save note"}</button>
          {saveNote.isError && <p className="mt-2 text-sm text-red-600">Could not save the note.</p>}</section>}
        {create.isError && <p className="mt-2 text-sm text-red-600">Could not add this guest to the list.</p>}</aside>
    </div>
    {removalCandidate && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="remove-guest-title">
      <section className="w-full max-w-md rounded bg-white p-6 shadow-xl"><h2 id="remove-guest-title" className="text-lg font-semibold">Remove {removalCandidate.requestedName} from the Guest List?</h2>
        <p className="mt-3 text-sm text-gray-700">This removes the guest from the list for {displayDate(serviceDate)} and releases any assigned bin. The reservation record remains in history.</p>
        {remove.isError && <p className="mt-3 text-sm text-red-600">Could not remove this guest. Please try again.</p>}
        <div className="mt-5 flex justify-end gap-3"><button type="button" disabled={remove.isPending} onClick={() => setRemovalCandidate(null)} className="rounded border px-3 py-2 text-sm hover:bg-gray-50">Cancel</button><button type="button" disabled={remove.isPending} onClick={confirmRemoval} className="rounded bg-red-700 px-3 py-2 text-sm text-white hover:bg-red-800 disabled:opacity-50">{remove.isPending ? "Removing…" : "Remove guest"}</button></div>
      </section>
    </div>}
    {statusChangeCandidate && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="status-change-title">
      <section className="w-full max-w-md rounded bg-white p-6 shadow-xl"><h2 id="status-change-title" className="text-lg font-semibold">Change {statusChangeCandidate.reservation.requestedName} to {statusChangeCandidate.status}?</h2>
        <p className="mt-3 text-sm text-gray-700">This will unassign any selected bin and return the Bin field to “Select an option.”</p>
        {status.isError && <p className="mt-3 text-sm text-red-600">Could not change this status. Please try again.</p>}
        <div className="mt-5 flex justify-end gap-3"><button type="button" disabled={status.isPending} onClick={() => setStatusChangeCandidate(null)} className="rounded border px-3 py-2 text-sm hover:bg-gray-50">Cancel</button><button type="button" disabled={status.isPending} onClick={confirmStatusChange} className="rounded bg-red-700 px-3 py-2 text-sm text-white hover:bg-red-800 disabled:opacity-50">{status.isPending ? "Changing…" : "Change status"}</button></div>
      </section>
    </div>}
  </main>;
}
*/
