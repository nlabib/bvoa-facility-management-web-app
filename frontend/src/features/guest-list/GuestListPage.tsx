import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createReservation, getReservations, getStorageBins, removeFromGuestList, updateReservation, updateReservationBin, updateReservationStatus } from "../../api/reservationApi";
import type { Reservation, ReservationInput } from "../../api/reservationApi";
import { assignGuestToRoom, getRooms } from "../../api/roomApi";
import { getAdminAccess } from "../../api/adminAccessApi";
import { updateRoomAssignmentCache } from "../../hooks/roomAssignmentCache";
import { GuestListSearch } from "./GuestListSearch";
import { GuestListNotesPanel } from "./GuestListNotesPanel";
import { GuestListAttendancePanel } from "./GuestListAttendancePanel";
import { BinReassignmentDialog, RemoveGuestDialog, StatusChangeDialog } from "./GuestListDialogs";
import { GuestListPrintTable, GuestListTable } from "./GuestListTable";
import { currentServiceDate, displayDate, formatStatus, statusClearsBin, today } from "./workflow";
import { useCreateGuest } from "../guests/useGuests";
import { getActivitiesOn } from "../../api/activityApi";
import { getSurveyPermissions } from "../../api/surveyApi";
import "./guest-list.css";

const GUEST_LIST_REFRESH_INTERVAL_MS = 5_000;

export default function GuestListPage() {
  const [serviceDate, setServiceDate] = useState(today);
  const [requestedDate, setRequestedDate] = useState(today);
  // Recomputed each render so a page left open past noon offers the newly opened list.
  const latestDate = currentServiceDate();
  const requestedFuture = requestedDate > latestDate;
  const [expanded, setExpanded] = useState<number | null>(null);
  const [notesFor, setNotesFor] = useState<Reservation | null>(null);
  const [attendanceFor, setAttendanceFor] = useState<Reservation | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [removalCandidate, setRemovalCandidate] = useState<Reservation | null>(null);
  const [statusChangeCandidate, setStatusChangeCandidate] = useState<{ reservation: Reservation; status: string } | null>(null);
  const [binChangeCandidate, setBinChangeCandidate] = useState<{ reservation: Reservation; storageBinId: number | null } | null>(null);
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const queryClient = useQueryClient();
  const queryKey = ["reservations", serviceDate];
  // Two staff members commonly check in and assign bins from separate screens.
  // Poll while this page is open so the next staff member sees that first step
  // without a manual refresh or navigation.
  const list = useQuery({ queryKey, queryFn: () => getReservations(serviceDate), refetchInterval: GUEST_LIST_REFRESH_INTERVAL_MS, refetchIntervalInBackground: true });
  const activities = useQuery({ queryKey: ["activities", "day", serviceDate], queryFn: () => getActivitiesOn(serviceDate) });
  const bins = useQuery({ queryKey: ["storage-bins"], queryFn: getStorageBins, refetchInterval: GUEST_LIST_REFRESH_INTERVAL_MS, refetchIntervalInBackground: true });
  const rooms = useQuery({ queryKey: ["rooms"], queryFn: getRooms });
  const access = useQuery({ queryKey: ["facility-admin-access"], queryFn: getAdminAccess, retry: false });
  const surveyPermissions = useQuery({ queryKey: ["survey-permissions"], queryFn: getSurveyPermissions, retry: false });
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const refreshReservationsAndBins = () => Promise.all([
    queryClient.invalidateQueries({ queryKey }),
    queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
  ]);
  const create = useMutation({ mutationFn: (input: ReservationInput) => createReservation(serviceDate, input), onSuccess: refresh });
  const edit = useMutation({ mutationFn: ({ id, input }: { id: number; input: ReservationInput }) => updateReservation(id, input), onSuccess: refresh });
  const status = useMutation({ mutationFn: ({ id, value }: { id: number; value: string }) => updateReservationStatus(id, value), onSuccess: refreshReservationsAndBins });
  const bin = useMutation({ mutationFn: ({ id, storageBinId }: { id: number; storageBinId: number | null }) => updateReservationBin(id, storageBinId), onSuccess: refreshReservationsAndBins });
  const room = useMutation({
    mutationFn: ({ reservationId, roomId }: { reservationId: number; roomId: number | null }) => assignGuestToRoom(reservationId, roomId),
    onSuccess: async (_data, variables) => {
      const reservation = list.data?.find((item) => item.reservationId === variables.reservationId);
      if (reservation?.checkedInGuestId !== null && reservation?.checkedInGuestId !== undefined) {
        updateRoomAssignmentCache(queryClient, {
          reservationId: reservation.reservationId,
          guestId: reservation.checkedInGuestId,
          guestName: reservation.requestedName,
          gender: null,
          status: reservation.status,
          serviceDate: reservation.serviceDate,
          previousRoomId: reservation.assignedRoomId,
          roomId: variables.roomId,
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reservations"] }),
        queryClient.invalidateQueries({ queryKey: ["rooms"] }),
        queryClient.invalidateQueries({ queryKey: ["room"] }),
        queryClient.invalidateQueries({ queryKey: ["room-assignment-candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["guests"] }),
      ]);
    },
  });
  const remove = useMutation({ mutationFn: removeFromGuestList, onSuccess: refreshReservationsAndBins });
  const createGuestProfile = useCreateGuest();
  const saveNote = useMutation({ mutationFn: (reservation: Reservation) => updateReservation(reservation.reservationId, { requestedName: reservation.requestedName, programCode: reservation.programCode, lateArrivalReason: reservation.lateArrivalReason ?? "", notes: noteDraft }), onSuccess: () => { setNotesFor(null); setNoteDraft(""); refresh(); } });
  const reservations = list.data ?? [];
  const statusCounts = reservations.reduce<Map<string, number>>((counts, reservation) => {
    counts.set(reservation.status, (counts.get(reservation.status) ?? 0) + 1);
    return counts;
  }, new Map());
  const sortedStatusCounts = [...statusCounts.entries()].sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0]));
  const sortedReservations = [...reservations].sort((first, second) => {
    const checkInOrder = (reservation: Reservation) => reservation.confirmationCount === 1 ? 0 : reservation.confirmationCount === 0 ? 1 : 2;
    return checkInOrder(first) - checkInOrder(second);
  });
  const visibleReservations = statusFilters.length === 0
    ? sortedReservations
    : sortedReservations.filter((reservation) => statusFilters.includes(reservation.status));
  const listedGuestIds = new Set(reservations.flatMap((reservation) => reservation.listedGuestId === null ? [] : [reservation.listedGuestId]));

  function toggleStatusFilter(statusValue: string) {
    setStatusFilters((filters) => filters.includes(statusValue)
      ? filters.filter((filter) => filter !== statusValue)
      : [...filters, statusValue]);
  }

  async function createAndAdd(name: string) {
    const parts = name.trim().split(/\s+/);
    const firstName = parts.shift() ?? "";
    const lastName = parts.join(" ");
    const guest = await createGuestProfile.mutateAsync({ firstName, lastName });
    await create.mutateAsync({ requestedName: guest.name, guestProfileId: guest.id });
  }

  function changeStatus(reservation: Reservation, nextStatus: string) {
    if (statusClearsBin(nextStatus)) setStatusChangeCandidate({ reservation, status: nextStatus });
    else status.mutate({ id: reservation.reservationId, value: nextStatus });
  }

  function changeBin(reservation: Reservation, storageBinId: number | null) {
    const replacesActiveBin = reservation.assignedBinId !== null
      && reservation.assignedBinId !== storageBinId;
    const reassignsAfterRelease = reservation.assignedBinId === null
      && (reservation.lastAssignedBinLabel !== null || reservation.lastBinWasUnassigned)
      && !(reservation.lastBinWasUnassigned && storageBinId === null);
    if (replacesActiveBin || reassignsAfterRelease) {
      setBinChangeCandidate({ reservation, storageBinId });
    } else {
      bin.mutate({ id: reservation.reservationId, storageBinId });
    }
  }

  function confirmRemoval() {
    if (removalCandidate) remove.mutate(removalCandidate.reservationId, { onSuccess: () => {
      setRemovalCandidate(null); setExpanded(null);
      if (notesFor?.reservationId === removalCandidate.reservationId) setNotesFor(null);
      if (attendanceFor?.reservationId === removalCandidate.reservationId) setAttendanceFor(null);
    }});
  }

  return <main className="guest-list-print-root w-full p-6">
    <GuestListPrintTable reservations={visibleReservations} activities={activities.data ?? []} title={`Guest List for ${displayDate(serviceDate)}`} />
    <div className="guest-list-screen guest-list-grid">
      <div className="guest-list-toolbar"><h1 className="text-2xl font-semibold">Guest List for {displayDate(serviceDate)}</h1>
        <button type="button" disabled={activities.isLoading} onClick={() => window.print()} className="guest-list-print-button print:hidden disabled:cursor-not-allowed disabled:opacity-50">{activities.isLoading ? "Loading event details…" : "Print list"}</button>
        <div className="print:hidden ml-auto flex items-center gap-2"><label className="flex items-center gap-2 text-sm">Date<input aria-label="Guest list date" type="date" value={requestedDate} max={latestDate} onChange={(event) => setRequestedDate(event.target.value)} className="guest-list-select" /></label>
          <button type="button" disabled={!requestedDate || requestedFuture} title={requestedFuture ? "This date's Guest List opens at 12:00 PM Eastern that day" : undefined} onClick={() => setServiceDate(requestedDate)} className="guest-list-date-button disabled:cursor-not-allowed disabled:opacity-50">Go</button>
        </div>
      </div>
      <section className="guest-list-table-section min-w-0">
      {list.isLoading && <p>Loading guest list…</p>}{list.isError && <p className="text-red-600">Could not load the guest list.</p>}
      {!list.isLoading && !list.isError && <>
        {rooms.isError && access.data?.canConfigureFacility && <p role="alert" className="mb-2 text-sm text-red-600">Could not load rooms for assignment.</p>}
        {reservations.length > 0 && <div className="guest-list-filters print:hidden">
          <p className="guest-list-filters__copy">Filter guests by status — select one or more status counts.</p>
          <div className="guest-list-filter-list">
            {sortedStatusCounts.map(([statusValue, count]) => <button key={statusValue} type="button" onClick={() => toggleStatusFilter(statusValue)} aria-pressed={statusFilters.includes(statusValue)} className={`guest-list-filter${statusFilters.includes(statusValue) ? " guest-list-filter--active" : ""}`}>{formatStatus(statusValue)} · {count}</button>)}
            <button type="button" onClick={() => setStatusFilters([])} disabled={statusFilters.length === 0} aria-hidden={statusFilters.length === 0} tabIndex={statusFilters.length === 0 ? -1 : undefined} className={`guest-list-clear-filters${statusFilters.length === 0 ? " guest-list-clear-filters--hidden" : ""}`}>Clear filters</button>
          </div>
        </div>}
        <GuestListTable reservations={visibleReservations} bins={bins.data ?? []} rooms={rooms.data ?? []} canAssignRooms={access.data?.canConfigureFacility === true && serviceDate === latestDate} canAdministerSurvey={surveyPermissions.data?.canAdminister === true} roomPending={room.isPending || rooms.isPending} roomsError={rooms.isError} expandedId={expanded} binPending={bin.isPending} onToggleExpanded={(id) => setExpanded(expanded === id ? null : id)} onEdit={(reservation, input) => edit.mutate({ id: reservation.reservationId, input: { requestedName: reservation.requestedName, programCode: reservation.programCode, lateArrivalReason: input.lateArrivalReason, notes: reservation.notes ?? "" } })} onBinChange={changeBin} onRoomChange={(reservation, roomId) => room.mutate({ reservationId: reservation.reservationId, roomId })} onStatusChange={changeStatus} onOpenNotes={(reservation) => { setNotesFor(reservation); setNoteDraft(reservation.notes ?? ""); }} onOpenAttendance={setAttendanceFor} onRequestRemoval={setRemovalCandidate} />
        {room.isError && <p role="alert" className="mt-2 text-sm text-red-600">Could not assign the guest to the selected room.</p>}
      </>}
      </section><aside className="guest-list-sidebar print:hidden"><GuestListSearch listedGuestIds={listedGuestIds} onAddExisting={async (id, name) => { await create.mutateAsync({ requestedName: name, guestProfileId: id }); }} onCreate={createAndAdd} />
      {notesFor && <GuestListNotesPanel reservation={notesFor} draft={noteDraft} pending={saveNote.isPending} isError={saveNote.isError} onDraftChange={setNoteDraft} onClose={() => setNotesFor(null)} onSave={() => saveNote.mutate(notesFor)} />}
      {create.isError && <p className="mt-2 text-sm text-red-600">Could not add this guest to the list.</p>}</aside></div>
    {attendanceFor && <div className="guest-list-dialog-overlay" role="dialog" aria-modal="true" aria-labelledby="event-attendance-title"><div className="guest-list-attendance-dialog"><GuestListAttendancePanel key={attendanceFor.reservationId} reservation={attendanceFor} serviceDate={serviceDate} onClose={() => setAttendanceFor(null)} /></div></div>}
    {removalCandidate && <RemoveGuestDialog reservation={removalCandidate} serviceDate={serviceDate} pending={remove.isPending} isError={remove.isError} onCancel={() => setRemovalCandidate(null)} onConfirm={confirmRemoval} />}
    {statusChangeCandidate && <StatusChangeDialog reservation={statusChangeCandidate.reservation} status={statusChangeCandidate.status} pending={status.isPending} isError={status.isError} onCancel={() => setStatusChangeCandidate(null)} onConfirm={() => status.mutate({ id: statusChangeCandidate.reservation.reservationId, value: statusChangeCandidate.status }, { onSuccess: () => setStatusChangeCandidate(null) })} />}
    {binChangeCandidate && <BinReassignmentDialog reservation={binChangeCandidate.reservation} nextBinLabel={bins.data?.find((bin) => bin.id === binChangeCandidate.storageBinId)?.label ?? null} pending={bin.isPending} isError={bin.isError} onCancel={() => setBinChangeCandidate(null)} onConfirm={() => bin.mutate({ id: binChangeCandidate.reservation.reservationId, storageBinId: binChangeCandidate.storageBinId }, { onSuccess: () => setBinChangeCandidate(null) })} />}
  </main>;
}
