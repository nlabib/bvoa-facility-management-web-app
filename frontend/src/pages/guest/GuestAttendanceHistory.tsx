import { useQuery } from "@tanstack/react-query";
import { formatDate, formatTime } from "../../lib/dates";
import { displayActivityType, getGuestActivities } from "../../api/activityApi";

export default function GuestAttendanceHistory({ guestId }: { guestId: number }) {
  const {
    data: activities,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["activities", guestId],
    queryFn: () => getGuestActivities(guestId),
  });

  const recentActivities = activities?.slice(0, 5) ?? [];
  const counts = new Map<string, number>();
  if (activities) {
    for (const a of recentActivities) {
      const type = displayActivityType(a.activityType);
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
  }
  const summary = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => `${type}: ${count}`)
    .join(" · ");

  return (
    <div className="guest-profile-panel guest-history">
      <h2 className="guest-history__title">Event Attendance</h2>
      {isLoading && <p className="guest-history__muted">Loading…</p>}
      {isError && <p className="guest-history__error">Could not load attendance history.</p>}
      {!isLoading && !isError && (
        <>
          {activities && activities.length > 0 ? (
            <>
              <p className="guest-history__summary">
                Last {recentActivities.length} events: {summary}
              </p>
              <table className="guest-history__table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Activity</th>
                  </tr>
                </thead>
                <tbody>
                  {recentActivities.map((a) => (
                    <tr key={a.id}>
                      <td>{formatDate(a.recordedAt)}</td>
                      <td>{formatTime(a.recordedAt)}</td>
                      <td>{displayActivityType(a.activityType)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p className="guest-history__muted">No attendance recorded yet.</p>
          )}
        </>
      )}
    </div>
  );
}
