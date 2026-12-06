import type { ReactNode } from "react";
import { useState } from "react";
import axios from "axios";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getStorageBinInventory } from "../api/storageBinApi";
import { getReservations, getStorageBins, type Reservation } from "../api/reservationApi";
import { getActiveAttendanceEvents } from "../api/eventApi";
import { currentServiceDate } from "../features/guest-list/workflow";
import GuestSuspensionDialog from "./guest/GuestSuspensionDialog";
import { displayGuestListName } from "../features/guest-list/GuestListTable";
import { getActiveSuspensions } from "../api/suspensionApi";
import "../features/guest-list/guest-list.css";
import "./dashboard.css";

function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) return error.response?.data?.message ?? error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}

const guestName = displayGuestListName;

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
    <section className="ui-card">
      <h2 className="dashboard-panel-title">
        {title}
        {subtitle !== undefined && <span className="dashboard-panel-subtitle">{subtitle}</span>}
      </h2>
      {children}
    </section>
  );
}

function ListMessage({ children, isError = false }: { children: ReactNode; isError?: boolean }) {
  return (
    <li
      className={`dashboard-list-message${isError ? " dashboard-list-message--error" : ""}`}
      role={isError ? "alert" : undefined}
    >
      {children}
    </li>
  );
}

export default function DashboardPage() {
  const serviceDate = currentServiceDate();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [suspensionGuest, setSuspensionGuest] = useState<{ id: number; name: string } | null>(null);

  const reservations = useQuery({
    queryKey: ["reservations", serviceDate],
    queryFn: () => getReservations(serviceDate),
  });
  const binSummary = useQuery({
    queryKey: ["dashboard", "bin-summary"],
    queryFn: getBinSummary,
  });
  const pastEvents = useQuery({
    queryKey: ["attendance-events", today],
    queryFn: () => getActiveAttendanceEvents(today),
  });

  const byName = (a: Reservation, b: Reservation) => guestName(a).localeCompare(guestName(b));
  const checkedIn = (reservations.data ?? [])
    .filter((r) => r.status !== "CALLED_IN")
    .sort(
      (a, b) => Number(a.assignedBinId != null) - Number(b.assignedBinId != null) || byName(a, b),
    );
  const guestIds = checkedIn.flatMap((r) => {
    const id = r.checkedInGuestId ?? r.listedGuestId;
    return id == null ? [] : [id];
  });
  const suspensions = useQuery({
    queryKey: ["suspensions", "active", guestIds],
    queryFn: () => getActiveSuspensions(guestIds),
    enabled: guestIds.length > 0,
  });
  const suspendedGuestIds = new Set((suspensions.data ?? []).map((s) => s.guestId));
  const guestCount = (count: number) => (reservations.isSuccess ? `${count} guests` : "…");

  const bins = binSummary.data;
  const binsAvailable = bins ? String(bins.available) : binSummary.isError ? "–" : "…";
  const binsTotal = bins ? String(bins.total) : binSummary.isError ? "–" : "…";
  const linen = bins?.linen;
  const linenValue = (count: number | undefined) =>
    linen && bins ? `${count}/${bins.total}` : binSummary.isPending ? "…" : "–";

  return (
    <div className="dashboard">
      <h1>Dashboard</h1>

      <div className="dashboard-grid">
        {/* Guest check-in status */}
        <div className="dashboard-primary">
          <Panel title="Vacant Bins">
            <p className="dashboard-detail">
              {binsAvailable}/{binsTotal}
            </p>
          </Panel>
          <section className="ui-card">
            <h2 className="dashboard-reservations-title">Reservations</h2>
            <p className="dashboard-reservations-count">
              {reservations.isError
                ? "Unable to load reservations"
                : guestCount(
                    (reservations.data ?? []).filter((r) => r.status === "CALLED_IN").length,
                  )}
            </p>
          </section>
          <Panel
            title="Checked In"
            subtitle={guestCount(checkedIn.length)}
          >
            <ul className="dashboard-guest-list">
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
                  r.assignedBinLabel != null
                    ? `Bin ${r.assignedBinLabel}`
                    : r.binSelectionMade
                      ? "None"
                      : "(Bin not assigned)";
                const guestId = r.checkedInGuestId ?? r.listedGuestId;
                return (
                  <li
                    key={r.reservationId}
                    className="dashboard-guest-row"
                  >
                    <div>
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
                      {guestId != null && suspendedGuestIds.has(guestId) && (
                        <span className="guest-list-suspension-status">(Currently suspended)</span>
                      )}
                    </div>
                    <div className="dashboard-guest-actions">
                      <span
                        className={
                          r.assignedBinId == null && !r.binSelectionMade
                            ? "dashboard-bin dashboard-bin--warning"
                            : "dashboard-bin"
                        }
                      >
                        {place}
                      </span>
                      {guestId != null && (
                        <button
                          type="button"
                          className="ui-compact-button"
                          onClick={() => setSuspensionGuest({ id: guestId, name: guestName(r) })}
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        <div className="dashboard-secondary">
          <Panel title="Linen Tracking">
            <ul className="dashboard-detail">
              <li className="dashboard-detail-row">
                <span>Clean</span>
                <span>{linenValue(linen?.clean)}</span>
              </li>
              <li className="dashboard-detail-row">
                <span>Dirty</span>
                <span>{linenValue(linen?.dirty)}</span>
              </li>
            </ul>
          </Panel>

          <Panel title="Today's Events">
            <ul className="dashboard-detail">
              {pastEvents.isPending && <ListMessage>Loading…</ListMessage>}
              {pastEvents.isError && (
                <ListMessage isError>{errorMessage(pastEvents.error)}</ListMessage>
              )}
              {pastEvents.isSuccess && pastEvents.data.length === 0 && (
                <ListMessage>No events scheduled today.</ListMessage>
              )}
              {pastEvents.data?.map((event) => (
                <li
                  key={event.id}
                  className="dashboard-detail-row"
                >
                  <Link
                    to="/activities"
                    className="hover:underline"
                  >
                    {event.name}
                  </Link>
                  <span>
                    {event.scheduledTime ? event.scheduledTime.slice(0, 5) : "Manual attendance"}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
      {suspensionGuest && (
        <GuestSuspensionDialog
          guestId={suspensionGuest.id}
          name={suspensionGuest.name}
          onClose={() => setSuspensionGuest(null)}
        />
      )}
    </div>
  );
}
