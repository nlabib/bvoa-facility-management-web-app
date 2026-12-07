import { useQuery } from "@tanstack/react-query";
import { formatDate } from "../../lib/dates";
import { rpc } from "../../services/rpc";

type StayHistory = { lastStay: string | null; years: { year: number; count: number }[] };

export default function GuestStayHistory({ guestId }: { guestId: number }) {
  const history = useQuery({
    queryKey: ["guest-stay-history", guestId],
    queryFn: () => rpc<StayHistory>("get_guest_stay_history", { p_guest_id: guestId }),
  });

  if (history.isLoading) return <p className="guest-history__muted">Loading stay history…</p>;
  if (history.isError) return <p className="guest-history__error">Could not load stay history.</p>;
  const data = history.data!;
  return (
    <div className="guest-profile-panel guest-history">
      <h2 className="guest-profile-panel__title">Visit History</h2>
      <p className="guest-history__summary">
        <strong>Last stay:</strong> {formatDate(data.lastStay, "No recorded stays")}
      </p>
      {data.years.length ? (
        <details>
          <summary className="guest-history__toggle">
            {data.years.reduce((total, item) => total + item.count, 0)} stay
            {data.years.reduce((total, item) => total + item.count, 0) === 1 ? "" : "s"} by year
          </summary>
          <ul className="guest-history__years">
            {data.years.map(({ year, count }) => (
              <li key={year}>
                {year}: {count} stay{count === 1 ? "" : "s"}
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="guest-history__muted">No recorded stays.</p>
      )}
    </div>
  );
}
