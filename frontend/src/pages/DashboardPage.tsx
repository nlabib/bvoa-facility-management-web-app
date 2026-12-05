import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { formatGuestSearchName } from "../api/guestDisplay";
import { formatSuspensionDate, getSuspendedGuests } from "../api/suspensionApi";
import "./dashboard.css";

function SuspendedGuestsQuickView() {
  const suspended = useQuery({
    queryKey: ["suspensions", "dashboard"],
    queryFn: getSuspendedGuests,
  });

  return (
    <section
      className="dashboard-card"
      aria-labelledby="dashboard-suspended-title"
    >
      <div className="dashboard-card__header">
        <h2 id="dashboard-suspended-title">
          Currently suspended
          {suspended.data && <span className="dashboard-card__count">{suspended.data.length}</span>}
        </h2>
        <Link
          to="/guests"
          className="dashboard-card__action"
        >
          Suspend a guest
        </Link>
      </div>

      {suspended.isPending ? (
        <p className="dashboard-card__empty">Loading suspensions…</p>
      ) : suspended.isError ? (
        <p
          className="dashboard-card__error"
          role="alert"
        >
          {axios.isAxiosError(suspended.error) && suspended.error.response?.status === 403
            ? "You don't have permission to view guests at this facility."
            : "Suspensions could not be loaded."}
        </p>
      ) : suspended.data.length === 0 ? (
        <p className="dashboard-card__empty">No one is suspended right now.</p>
      ) : (
        <table className="dashboard-suspended">
          <thead>
            <tr>
              <th>Guest</th>
              <th>Reason</th>
              <th>Since</th>
              <th>May return</th>
            </tr>
          </thead>
          <tbody>
            {suspended.data.map((entry) => (
              <tr key={entry.guest.id}>
                <td>
                  <Link
                    to="/guests/$guestId"
                    params={{ guestId: String(entry.guest.id) }}
                    search={{ tab: "Suspension" }}
                    className="dashboard-suspended__guest"
                  >
                    {formatGuestSearchName(entry.guest)}
                  </Link>
                </td>
                <td>{entry.reason}</td>
                <td>{formatSuspensionDate(entry.startsOn)}</td>
                <td className="dashboard-suspended__returns">
                  {formatSuspensionDate(entry.returnsOn)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function DashboardPage() {
  return (
    <main className="dashboard">
      <h1>Dashboard</h1>
      <SuspendedGuestsQuickView />
    </main>
  );
}

export default DashboardPage;
