import { useState } from "react";
import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createReservation,
  getReservations,
  getStorageBins,
  removeFromGuestList,
  updateReservation,
  updateReservationBin,
  updateReservationStatus,
} from "../../api/reservationApi";
import type { Reservation, ReservationInput } from "../../api/reservationApi";
import { assignGuestToRoom, getRooms } from "../../api/roomApi";
import { getAdminAccess } from "../../api/adminAccessApi";
import { displayGuestListName } from "../../api/guestDisplay";
import { Printer } from "lucide-react";
import { updateRoomAssignmentCache } from "../../hooks/roomAssignmentCache";
import { roomGenderAllows } from "../../lib/gender";
import { GuestListSearch } from "./GuestListSearch";
import { GuestListAttendancePanel } from "./GuestListAttendancePanel";
import { BinReassignmentDialog, RemoveGuestDialog, StatusChangeDialog } from "./GuestListDialogs";
import { GuestListPrintTable, GuestListTable } from "./GuestListTable";
import {
  currentServiceDate,
  displayDate,
  formatStatus,
  showsCheckInConfirmation,
  statusClearsBin,
  today,
} from "./workflow";
import { useCreateGuest } from "../guests/useGuests";
import { getActivitiesOn } from "../../api/activityApi";
import { getSurveyPermissions } from "../../api/surveyApi";
import { binAssignmentErrorMessage } from "./binAssignmentError";
import "./guest-list.css";

const GUEST_LIST_REFRESH_INTERVAL_MS = 5_000;

export default function GuestListPage() {
  const [serviceDate, setServiceDate] = useState(today);
  const [requestedDate, setRequestedDate] = useState(today);
  // Recomputed each render so a page left open past noon offers the newly opened list.
  const latestDate = currentServiceDate();
  const requestedFuture = requestedDate > latestDate;
  const [expanded, setExpanded] = useState<number | null>(null);
  const [attendanceFor, setAttendanceFor] = useState<Reservation | null>(null);
  const [suspendedGuest, setSuspendedGuest] = useState<string | null>(null);
  const [removalCandidate, setRemovalCandidate] = useState<Reservation | null>(null);
  const [statusChangeCandidate, setStatusChangeCandidate] = useState<{
    reservation: Reservation;
    status: string;
  } | null>(null);
  const [binChangeCandidate, setBinChangeCandidate] = useState<{
    reservation: Reservation;
    storageBinId: number | null;
  } | null>(null);
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const queryClient = useQueryClient();
  const queryKey = ["reservations", serviceDate];
  // Two staff members commonly check in and assign bins from separate screens.
  // Poll while this page is open so the next staff member sees that first step
  // without a manual refresh or navigation.
  const list = useQuery({
    queryKey,
    queryFn: () => getReservations(serviceDate),
    refetchInterval: GUEST_LIST_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: true,
  });
  const activities = useQuery({
    queryKey: ["activities", "day", serviceDate],
    queryFn: () => getActivitiesOn(serviceDate),
  });
  const bins = useQuery({
    queryKey: ["storage-bins"],
    queryFn: getStorageBins,
    refetchInterval: GUEST_LIST_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: true,
  });
  const rooms = useQuery({ queryKey: ["rooms"], queryFn: getRooms });
  const access = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });
  const canAssignRooms = access.data?.canConfigureFacility === true && serviceDate === latestDate;
  const surveyPermissions = useQuery({
    queryKey: ["survey-permissions"],
    queryFn: getSurveyPermissions,
    retry: false,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const refreshReservationsAndBins = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
    ]);
  const create = useMutation({
    mutationFn: (input: ReservationInput) => createReservation(serviceDate, input),
    onSuccess: refresh,
  });
  const edit = useMutation({
    mutationFn: ({ id, input }: { id: number; input: ReservationInput }) =>
      updateReservation(id, input),
    onSuccess: refresh,
  });
  const bin = useMutation({
    mutationFn: ({ id, storageBinId }: { id: number; storageBinId: number | null }) =>
      updateReservationBin(id, storageBinId),
    onSuccess: refreshReservationsAndBins,
  });
  const room = useMutation({
    mutationFn: ({ reservationId, roomId }: { reservationId: number; roomId: number | null }) =>
      assignGuestToRoom(reservationId, roomId),
    onSuccess: async (_data, variables) => {
      const reservation = queryClient
        .getQueryData<Reservation[]>(queryKey)
        ?.find((item) => item.reservationId === variables.reservationId);
      if (reservation && reservation.checkedInGuestId !== null) {
        updateRoomAssignmentCache(queryClient, {
          reservationId: reservation.reservationId,
          guestId: reservation.checkedInGuestId,
          guestName: reservation.requestedName,
          gender: reservation.checkedInGuestGender,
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
  const status = useMutation({
    mutationFn: ({ id, value }: { id: number; value: string }) =>
      updateReservationStatus(id, value),
    onSuccess: async (_data, { id, value }) => {
      if (!canAssignRooms || !showsCheckInConfirmation(value)) {
        await refreshReservationsAndBins();
        return;
      }

      const [updatedList, updatedRooms] = await Promise.all([
        list.refetch(),
        rooms.refetch(),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
      ]);
      if (!updatedList.isSuccess || !updatedRooms.isSuccess) return;

      const reservation = updatedList.data.find((item) => item.reservationId === id);
      if (
        !reservation ||
        !showsCheckInConfirmation(reservation.status) ||
        reservation.checkedInGuestId === null ||
        reservation.assignedRoomId !== null
      )
        return;

      const availableRooms = updatedRooms.data.filter(
        (option) =>
          (option.capacity === null || option.occupancyCount < option.capacity) &&
          roomGenderAllows(reservation.checkedInGuestGender, option.gender),
      );
      if (availableRooms.length === 1) {
        room.mutate({ reservationId: id, roomId: availableRooms[0].id });
      }
    },
  });
  const remove = useMutation({
    mutationFn: removeFromGuestList,
    onSuccess: refreshReservationsAndBins,
  });
  const createGuestProfile = useCreateGuest();
  const saveNote = useMutation({
    mutationFn: ({ reservation, notes }: { reservation: Reservation; notes: string }) =>
      updateReservation(reservation.reservationId, {
        requestedName: reservation.requestedName,
        programCode: reservation.programCode,
        lateArrivalReason: reservation.lateArrivalReason ?? "",
        notes,
      }),
    onSuccess: refresh,
  });
  const reservations = list.data ?? [];
  const binOptions = bins.data ?? [];
  const occupiedBins = binOptions.filter((item) => !item.available).length;
  const programBinCounts = new Map<number, { name: string; occupied: number; vacant: number }>();
  for (const item of binOptions) {
    if (item.programId == null) continue;
    const counts = programBinCounts.get(item.programId) ?? {
      name: item.programName ?? "Unnamed program",
      occupied: 0,
      vacant: 0,
    };
    if (item.available) counts.vacant += 1;
    else counts.occupied += 1;
    programBinCounts.set(item.programId, counts);
  }
  const statusCounts = reservations.reduce<Map<string, number>>((counts, reservation) => {
    counts.set(reservation.status, (counts.get(reservation.status) ?? 0) + 1);
    return counts;
  }, new Map());
  const sortedStatusCounts = [...statusCounts.entries()].sort(
    (first, second) => second[1] - first[1] || first[0].localeCompare(second[0]),
  );
  const sortedReservations = [...reservations].sort((first, second) =>
    displayGuestListName(first).localeCompare(displayGuestListName(second), "en", {
      sensitivity: "base",
      ignorePunctuation: true,
    }),
  );
  const visibleReservations =
    statusFilters.length === 0
      ? sortedReservations
      : sortedReservations.filter((reservation) => statusFilters.includes(reservation.status));
  const listedGuestIds = new Set(
    reservations.flatMap((reservation) =>
      reservation.listedGuestId === null ? [] : [reservation.listedGuestId],
    ),
  );

  function toggleStatusFilter(statusValue: string) {
    setStatusFilters((filters) =>
      filters.includes(statusValue)
        ? filters.filter((filter) => filter !== statusValue)
        : [...filters, statusValue],
    );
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
    bin.reset();
    const replacesActiveBin =
      reservation.assignedBinId !== null && reservation.assignedBinId !== storageBinId;
    const reassignsAfterRelease =
      reservation.assignedBinId === null &&
      (reservation.lastAssignedBinLabel !== null || reservation.lastBinWasUnassigned) &&
      !(reservation.lastBinWasUnassigned && storageBinId === null);
    if (replacesActiveBin || reassignsAfterRelease) {
      setBinChangeCandidate({ reservation, storageBinId });
    } else {
      bin.mutate({ id: reservation.reservationId, storageBinId });
    }
  }

  function confirmRemoval() {
    if (removalCandidate)
      remove.mutate(removalCandidate.reservationId, {
        onSuccess: () => {
          setRemovalCandidate(null);
          setExpanded(null);
          if (attendanceFor?.reservationId === removalCandidate.reservationId)
            setAttendanceFor(null);
        },
      });
  }

  return (
    <main className="guest-list-print-root">
      <GuestListPrintTable
        reservations={visibleReservations}
        activities={activities.data ?? []}
        bins={binOptions}
        title={`Guest List for ${displayDate(serviceDate)}`}
        binSummary={
          bins.isPending
            ? null
            : bins.isError
              ? null
              : {
                  vacant: binOptions.length - occupiedBins,
                  total: binOptions.length,
                  programs: [...programBinCounts.entries()]
                    .sort((a, b) => a[1].name.localeCompare(b[1].name))
                    .map(([id, counts]) => ({
                      id,
                      name: counts.name,
                      vacant: counts.vacant,
                      total: counts.occupied + counts.vacant,
                    })),
                }
        }
      />
      <div className="guest-list-screen guest-list-grid">
        <div className="guest-list-toolbar">
          <h1 className="guest-list-toolbar__title">Guest List for {displayDate(serviceDate)}</h1>
          <button
            type="button"
            disabled={activities.isLoading}
            onClick={() => window.print()}
            className="guest-list-print-button"
          >
            <Printer
              size={16}
              aria-hidden="true"
            />
            {activities.isLoading ? "Loading event details…" : "Print list"}
          </button>
          <div className="guest-list-date-controls">
            <label>
              Date
              <input
                aria-label="Guest list date"
                type="date"
                value={requestedDate}
                max={latestDate}
                onChange={(event) => setRequestedDate(event.target.value)}
                className="guest-list-select"
              />
            </label>
            <button
              type="button"
              disabled={!requestedDate || requestedFuture}
              title={
                requestedFuture
                  ? "This date's Guest List opens at 12:00 PM Eastern that day"
                  : undefined
              }
              onClick={() => setServiceDate(requestedDate)}
              className="guest-list-date-button"
            >
              Go
            </button>
          </div>
        </div>
        <section className="guest-list-table-section">
          {list.isLoading && <p>Loading guest list…</p>}
          {list.isError && <p className="guest-list-error">Could not load the guest list.</p>}
          {!list.isLoading && !list.isError && (
            <>
              {rooms.isError && access.data?.canConfigureFacility && (
                <p
                  role="alert"
                  className="guest-list-error guest-list-error--before-table"
                >
                  Could not load rooms for assignment.
                </p>
              )}
              {reservations.length > 0 && (
                <p className="guest-list-filters__copy print:hidden">
                  Filter guests by status — select one or more status counts.
                </p>
              )}
              <div className="guest-list-table-controls print:hidden">
                {reservations.length > 0 && (
                  <div className="guest-list-filters">
                    <div className="guest-list-filter-list">
                      {sortedStatusCounts.map(([statusValue, count]) => (
                        <button
                          key={statusValue}
                          type="button"
                          onClick={() => toggleStatusFilter(statusValue)}
                          aria-pressed={statusFilters.includes(statusValue)}
                          className={`guest-list-filter${statusFilters.includes(statusValue) ? " guest-list-filter--active" : ""}`}
                        >
                          {formatStatus(statusValue)} · {count}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setStatusFilters([])}
                        disabled={statusFilters.length === 0}
                        aria-hidden={statusFilters.length === 0}
                        tabIndex={statusFilters.length === 0 ? -1 : undefined}
                        className={`guest-list-clear-filters${statusFilters.length === 0 ? " guest-list-clear-filters--hidden" : ""}`}
                      >
                        Clear filters
                      </button>
                    </div>
                  </div>
                )}
                <div
                  className="guest-list-bin-summary"
                  aria-label="Current bin occupancy"
                >
                  {bins.isPending ? (
                    <p>Loading bin occupancy…</p>
                  ) : bins.isError ? (
                    <p role="alert">Could not load bin occupancy.</p>
                  ) : (
                    <>
                      <p className="guest-list-bin-summary__total">
                        <strong>
                          Vacant bins: {binOptions.length - occupiedBins} / {binOptions.length}
                        </strong>
                      </p>
                      {[...programBinCounts.entries()]
                        .sort((a, b) => a[1].name.localeCompare(b[1].name))
                        .map(([id, counts]) => (
                          <p
                            key={id}
                            className="guest-list-bin-summary__program"
                          >
                            {counts.name}: {counts.vacant} / {counts.occupied + counts.vacant}{" "}
                            vacant
                          </p>
                        ))}
                    </>
                  )}
                </div>
              </div>
              {bin.isError && !binChangeCandidate && (
                <p
                  role="alert"
                  className="guest-list-error guest-list-error--before-table"
                >
                  {binAssignmentErrorMessage(bin.error)}
                </p>
              )}
              {status.isError && !statusChangeCandidate && (
                <p
                  role="alert"
                  className="guest-list-error guest-list-error--before-table"
                >
                  Could not update the guest’s status.
                </p>
              )}
              <GuestListTable
                reservations={visibleReservations}
                bins={binOptions}
                rooms={rooms.data ?? []}
                canAssignRooms={canAssignRooms}
                canAdministerSurvey={surveyPermissions.data?.canAdminister === true}
                roomPending={room.isPending || rooms.isPending || status.isPending}
                roomsError={rooms.isError}
                expandedId={expanded}
                binPending={bin.isPending}
                statusPending={status.isPending}
                onToggleExpanded={(id) => setExpanded(expanded === id ? null : id)}
                onEdit={(reservation, input) =>
                  edit.mutate({
                    id: reservation.reservationId,
                    input: {
                      requestedName: reservation.requestedName,
                      programCode: reservation.programCode,
                      lateArrivalReason: input.lateArrivalReason,
                      notes: reservation.notes ?? "",
                    },
                  })
                }
                onBinChange={changeBin}
                onRoomChange={(reservation, roomId) =>
                  room.mutate({ reservationId: reservation.reservationId, roomId })
                }
                onStatusChange={changeStatus}
                onSaveNotes={(reservation, notes) =>
                  saveNote.mutateAsync({ reservation, notes }).then(() => undefined)
                }
                onOpenAttendance={setAttendanceFor}
                onRequestRemoval={setRemovalCandidate}
              />
              {room.isError && (
                <p
                  role="alert"
                  className="guest-list-error guest-list-error--after-control"
                >
                  Could not assign the guest to the room.
                </p>
              )}
            </>
          )}
        </section>
        <aside className="guest-list-sidebar print:hidden">
          <GuestListSearch
            listedGuestIds={listedGuestIds}
            onAddExisting={async (id, name) => {
              try {
                await create.mutateAsync({ requestedName: name, guestProfileId: id });
              } catch (error) {
                if (
                  axios.isAxiosError<{ message?: string }>(error) &&
                  error.response?.status === 409 &&
                  error.response.data?.message ===
                    "This guest is suspended for the selected service date"
                ) {
                  setSuspendedGuest(name);
                  create.reset();
                }
                throw error;
              }
            }}
            onCreate={createAndAdd}
          />
          {create.isError && (
            <p className="guest-list-error guest-list-error--after-control">
              Could not add this guest to the list.
            </p>
          )}
        </aside>
      </div>
      {suspendedGuest && (
        <div
          className="guest-list-dialog-overlay"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="suspended-guest-title"
          aria-describedby="suspended-guest-copy"
        >
          <section className="guest-list-dialog">
            <h2
              id="suspended-guest-title"
              className="guest-list-dialog-title"
            >
              Guest is suspended
            </h2>
            <p
              id="suspended-guest-copy"
              className="guest-list-dialog-copy"
            >
              {suspendedGuest} has an active suspension for {displayDate(serviceDate)} and cannot be
              added to this Guest List.
            </p>
            <div className="guest-list-dialog-actions">
              <button
                type="button"
                autoFocus
                className="guest-list-cancel-button"
                onClick={() => setSuspendedGuest(null)}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}
      {attendanceFor && (
        <div
          className="guest-list-dialog-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-attendance-title"
        >
          <div className="guest-list-attendance-dialog">
            <GuestListAttendancePanel
              key={attendanceFor.reservationId}
              reservation={attendanceFor}
              serviceDate={serviceDate}
              onClose={() => setAttendanceFor(null)}
            />
          </div>
        </div>
      )}
      {removalCandidate && (
        <RemoveGuestDialog
          reservation={removalCandidate}
          serviceDate={serviceDate}
          pending={remove.isPending}
          isError={remove.isError}
          onCancel={() => setRemovalCandidate(null)}
          onConfirm={confirmRemoval}
        />
      )}
      {statusChangeCandidate && (
        <StatusChangeDialog
          reservation={statusChangeCandidate.reservation}
          status={statusChangeCandidate.status}
          pending={status.isPending}
          isError={status.isError}
          onCancel={() => setStatusChangeCandidate(null)}
          onConfirm={() =>
            status.mutate(
              {
                id: statusChangeCandidate.reservation.reservationId,
                value: statusChangeCandidate.status,
              },
              { onSuccess: () => setStatusChangeCandidate(null) },
            )
          }
        />
      )}
      {binChangeCandidate && (
        <BinReassignmentDialog
          reservation={binChangeCandidate.reservation}
          nextBinLabel={
            bins.data?.find((bin) => bin.id === binChangeCandidate.storageBinId)?.label ?? null
          }
          pending={bin.isPending}
          isError={bin.isError}
          errorMessage={binAssignmentErrorMessage(bin.error)}
          onCancel={() => {
            bin.reset();
            setBinChangeCandidate(null);
          }}
          onConfirm={() =>
            bin.mutate(
              {
                id: binChangeCandidate.reservation.reservationId,
                storageBinId: binChangeCandidate.storageBinId,
              },
              { onSuccess: () => setBinChangeCandidate(null) },
            )
          }
        />
      )}
    </main>
  );
}
