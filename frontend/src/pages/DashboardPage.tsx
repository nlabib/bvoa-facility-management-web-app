import type { ReactNode } from "react";
import axios from "axios";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getStorageBinInventory } from "../api/storageBinApi";
import {
  getReservations,
  getStorageBins,
  updateReservationStatus,
  type Reservation,
} from "../api/reservationApi";
import { getActivitiesOn } from "../api/activityApi";
import { currentServiceDate } from "../features/guest-list/workflow";

const CHECKED_IN_STATUSES = new Set(["CHECKED_IN", "OVERFLOW"]);
/** Reservation statuses still expected to arrive. */
const EXPECTED_STATUSES = new Set(["CALLED_IN"]);
/** Activity types shown under Past Events (the rest are daily services). */
const EVENT_TYPES = new Set(["Movie", "Art"]);
const PAST_EVENT_LIMIT = 3;
const PAST_EVENT_LOOKBACK_DAYS = 28;

const tileClass =
  "flex h-20 items-center justify-center rounded-2xl border border-[#374151] bg-[#1f2937] px-3 text-lg text-white shadow-sm hover:bg-[#374151]";
const smallButtonClass =
  "shrink-0 cursor-pointer rounded bg-[#1f2937] px-2.5 py-1 text-xs text-white hover:bg-[#374151] disabled:cursor-not-allowed disabled:opacity-60";

function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) return error.response?.data?.message ?? error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}

function guestName(reservation: Reservation): string {
  if (reservation.preferredName && reservation.lastName) {
    return `${reservation.preferredName} ${reservation.lastName}`;
  }
  return reservation.requestedName;
}

/** YYYY-MM-DD for `daysBack` days before the given YYYY-MM-DD date. */
function shiftDate(isoDate: string, daysBack: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - daysBack);
  return date.toISOString().slice(0, 10);
}

/** "2026-10-30" -> "10/30" */
function shortDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${month}/${day}`;
}

interface PastEvent {
  name: string;
  date: string;
}

async function getPastEvents(today: string): Promise<PastEvent[]> {
  const events: PastEvent[] = [];
  for (
    let start = 1;
    start <= PAST_EVENT_LOOKBACK_DAYS && events.length < PAST_EVENT_LIMIT;
    start += 7
  ) {
    const dates = Array.from({ length: 7 }, (_, i) => shiftDate(today, start + i));
    const days = await Promise.all(dates.map((date) => getActivitiesOn(date)));
    days.forEach((records, i) => {
      const types = new Set(
        records.map((r) => r.activityType).filter((type) => EVENT_TYPES.has(type)),
      );
      types.forEach((type) => events.push({ name: type, date: dates[i] }));
    });
  }
  return events.slice(0, PAST_EVENT_LIMIT);
}

/** Bin + linen counts. Falls back to the bin options list for staff who can't read the inventory. */
async function getBinSummary() {
  try {
    const bins = await getStorageBinInventory();
    return {
      available: bins.filter((bin) => bin.available).length,
      total: bins.length,
      linen: {
        clean: bins.filter((bin) => bin.linensFresh === true).length,
        dirty: bins.filter((bin) => bin.linensFresh === false).length,
      },
    };
  } catch {
    const options = await getStorageBins();
    return {
      available: options.filter((bin) => bin.available).length,
      total: options.length,
      linen: null,
    };
  }
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-md bg-[#f2f2f2] px-4 py-3">
      <h2 className="mb-2 text-center text-lg font-semibold text-gray-900">
        {title}
        {subtitle !== undefined && (
          <span className="mt-0.5 block text-xs text-gray-600">{subtitle}</span>
        )}
      </h2>
      {children}
    </section>
  );
}

function ListMessage({ children, isError = false }: { children: ReactNode; isError?: boolean }) {
  return (
    <li
      className={`py-2 text-sm ${isError ? "text-red-600" : "text-gray-600"}`}
      role={isError ? "alert" : undefined}
    >
      {children}
    </li>
  );
}

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const serviceDate = currentServiceDate();

  const reservations = useQuery({
    queryKey: ["reservations", serviceDate],
    queryFn: () => getReservations(serviceDate),
  });
  const binSummary = useQuery({
    queryKey: ["dashboard", "bin-summary"],
    queryFn: getBinSummary,
  });
  const pastEvents = useQuery({
    queryKey: ["activities", "past-events", serviceDate],
    queryFn: () => getPastEvents(serviceDate),
  });

  const checkIn = useMutation({
    mutationFn: (reservation: Reservation) =>
      updateReservationStatus(reservation.reservationId, "CHECKED_IN"),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reservations"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", "bin-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
      ]),
  });

  const byName = (a: Reservation, b: Reservation) => guestName(a).localeCompare(guestName(b));
  const checkedIn = (reservations.data ?? [])
    .filter((r) => CHECKED_IN_STATUSES.has(r.status))
    .sort(byName);
  const expected = (reservations.data ?? [])
    .filter((r) => EXPECTED_STATUSES.has(r.status))
    .sort(byName);
  const guestCount = (count: number) => (reservations.isSuccess ? `${count} guests` : "…");

  const bins = binSummary.data;
  const binsAvailable = bins ? String(bins.available) : binSummary.isError ? "–" : "…";
  const binsTotal = bins ? String(bins.total) : binSummary.isError ? "–" : "…";
  const linen = bins?.linen;
  const linenValue = (count: number | undefined) =>
    linen && bins ? `${count}/${bins.total}` : binSummary.isPending ? "…" : "–";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>

      {/* Quick-action tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:gap-12">
        <Link
          to="/storage-bins"
          className={`${tileClass} flex-col !items-start`}
          aria-label={`Available bins: ${binsAvailable} of ${binsTotal}. Open Storage Bins`}
        >
          <span className="text-base">Available Bins</span>
          <span className="self-center text-2xl">
            {binsAvailable}/{binsTotal}
          </span>
        </Link>
        <Link
          to="/guests"
          className={tileClass}
        >
          Guest Search
        </Link>
      </div>

      {checkIn.isError && (
        <p
          role="alert"
          className="text-red-600"
        >
          {errorMessage(checkIn.error)}
        </p>
      )}
      {checkIn.isSuccess && (
        <p
          role="status"
          className="text-green-700"
        >
          {guestName(checkIn.variables)} checked in.
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,32rem)_1fr] lg:gap-10">
        {/* Guest check-in status */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Panel
            title="Checked In"
            subtitle={guestCount(checkedIn.length)}
          >
            <ul className="min-h-72">
              {reservations.isPending && <ListMessage>Loading…</ListMessage>}
              {reservations.isError && (
                <ListMessage isError>{errorMessage(reservations.error)}</ListMessage>
              )}
              {reservations.isSuccess && checkedIn.length === 0 && (
                <ListMessage>No guests checked in yet.</ListMessage>
              )}
              {checkedIn.map((r) => {
                // There is no bed assignment in the backend yet, so show the storage bin.
                const place =
                  r.status === "OVERFLOW"
                    ? "Overflow"
                    : r.assignedBinLabel != null
                      ? `Bin ${r.assignedBinLabel}`
                      : "";
                const guestId = r.checkedInGuestId ?? r.listedGuestId;
                return (
                  <li
                    key={r.reservationId}
                    className="flex items-center justify-between gap-3 px-1 py-2 text-sm"
                  >
                    {guestId != null ? (
                      <Link
                        to="/guests/$guestId"
                        params={{ guestId: String(guestId) }}
                        className="hover:underline"
                      >
                        {guestName(r)}
                      </Link>
                    ) : (
                      <span>{guestName(r)}</span>
                    )}
                    <span className="text-xs text-gray-600">{place}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel
            title="Not Yet Checked In"
            subtitle={guestCount(expected.length)}
          >
            <ul className="min-h-72">
              {reservations.isPending && <ListMessage>Loading…</ListMessage>}
              {reservations.isError && (
                <ListMessage isError>{errorMessage(reservations.error)}</ListMessage>
              )}
              {reservations.isSuccess && expected.length === 0 && (
                <ListMessage>Everyone on tonight's list has arrived.</ListMessage>
              )}
              {expected.map((r) => {
                const checkingIn =
                  checkIn.isPending && checkIn.variables?.reservationId === r.reservationId;
                return (
                  <li
                    key={r.reservationId}
                    className="flex items-center justify-between gap-3 px-1 py-2 text-sm"
                  >
                    <span>{guestName(r)}</span>
                    <button
                      type="button"
                      className={smallButtonClass}
                      disabled={checkIn.isPending}
                      onClick={() => checkIn.mutate(r)}
                      aria-label={`Check in ${guestName(r)}`}
                    >
                      {checkingIn ? "Checking in…" : "Check In"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        <div className="flex flex-col gap-6 lg:gap-10">
          <Panel title="Linen Tracking">
            <ul className="text-sm">
              <li className="flex justify-between py-2">
                <span>Clean</span>
                <span>{linenValue(linen?.clean)}</span>
              </li>
              <li className="flex justify-between py-2">
                <span>Dirty</span>
                <span>{linenValue(linen?.dirty)}</span>
              </li>
            </ul>
          </Panel>

          <Panel title="Past Events">
            <ul className="text-sm">
              {pastEvents.isPending && <ListMessage>Loading…</ListMessage>}
              {pastEvents.isError && (
                <ListMessage isError>{errorMessage(pastEvents.error)}</ListMessage>
              )}
              {pastEvents.isSuccess && pastEvents.data.length === 0 && (
                <ListMessage>No recent events.</ListMessage>
              )}
              {pastEvents.data?.map((event) => (
                <li
                  key={`${event.name}-${event.date}`}
                  className="flex justify-between py-2"
                >
                  <Link
                    to="/activities"
                    className="hover:underline"
                  >
                    {event.name}
                  </Link>
                  <span>{shortDate(event.date)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
