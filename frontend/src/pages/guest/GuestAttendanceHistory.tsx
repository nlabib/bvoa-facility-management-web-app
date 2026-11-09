import { useQuery } from "@tanstack/react-query";
import { displayActivityType, getGuestActivities } from "../../api/activityApi";

export default function GuestAttendanceHistory({ guestId }: { guestId: number }) {
  const { data: activities, isLoading, isError } = useQuery({
    queryKey: ["activities", guestId],
    queryFn: () => getGuestActivities(guestId),
  });

  const counts = new Map<string, number>();
  if (activities) {
    for (const a of activities) {
      const type = displayActivityType(a.activityType);
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
  }
  const summary = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => `${type}: ${count}`)
    .join(" · ");

  return (
    <div className="mt-6 rounded-lg border border-gray-200 bg-white p-6">
      <h2 className="mb-4 text-lg font-semibold text-gray-900">Event attendance</h2>
      {isLoading && <p className="text-sm text-gray-500">Loading…</p>}
      {isError && <p className="text-sm text-red-600">Could not load attendance history.</p>}
      {!isLoading && !isError && (
        <>
          {activities && activities.length > 0 ? (
            <>
              <p className="mb-3 text-sm text-gray-600">{summary}</p>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="pb-2 pr-4 font-medium">Date</th>
                    <th className="pb-2 pr-4 font-medium">Time</th>
                    <th className="pb-2 font-medium">Activity</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((a) => (
                    <tr key={a.id} className="border-b border-gray-100">
                      <td className="py-2 pr-4">{a.recordedAt.slice(0, 10)}</td>
                      <td className="py-2 pr-4">{a.recordedAt.slice(11, 16)}</td>
                      <td className="py-2">{displayActivityType(a.activityType)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p className="text-sm text-gray-500">No attendance recorded yet.</p>
          )}
        </>
      )}
    </div>
  );
}
