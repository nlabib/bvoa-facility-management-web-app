import { useState, type SubmitEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { activityTypes, getActivitiesOn, recordActivity } from "../api/activityApi";
import { useGuestSearch } from "../hooks/useGuests";

function todayIsoDate() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function ActivityLogPage() {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(todayIsoDate());
  const [activityType, setActivityType] = useState(activityTypes[0]);
  const [guestTerm, setGuestTerm] = useState("");
  const [selectedGuest, setSelectedGuest] = useState<{ id: number; name: string } | null>(null);

  const dayQuery = useQuery({
    queryKey: ["activities", "day", date],
    queryFn: () => getActivitiesOn(date),
  });

  const guestSearch = useGuestSearch(
    guestTerm.trim(),
    guestTerm.trim().length > 0 && selectedGuest === null,
  );

  const record = useMutation({
    mutationFn: () => recordActivity(selectedGuest!.id, activityType),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activities"] });
      setSelectedGuest(null);
      setGuestTerm("");
    },
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    record.mutate();
  }

  const records = dayQuery.data ?? [];
  const counts = records.reduce<Map<string, number>>((map, r) => {
    map.set(r.activityType, (map.get(r.activityType) ?? 0) + 1);
    return map;
  }, new Map());
  const sortedCounts = [...counts.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <main className="w-full max-w-5xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Activities &amp; events</h1>
      <p className="text-gray-600">
        Record attendance and review what happened on any day. Attendance can also be logged from the Guest List.
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Record attendance */}
        <section className="rounded-lg border border-gray-200 bg-white p-4 lg:col-span-1">
          <h2 className="mb-3 font-semibold">Record attendance</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="activity-guest-search" className="block font-medium">Guest</label>
              {selectedGuest ? (
                <div className="mt-1 flex items-center justify-between rounded border p-2">
                  <span className="text-sm">{selectedGuest.name}</span>
                  <button
                    type="button"
                    className="text-sm text-blue-600 hover:underline"
                    onClick={() => {
                      setSelectedGuest(null);
                      setGuestTerm("");
                    }}
                  >
                    Change
                  </button>
                </div>
              ) : (
                <>
                  <input
                    id="activity-guest-search"
                    type="text"
                    placeholder="Search by name"
                    value={guestTerm}
                    onChange={(event) => setGuestTerm(event.target.value)}
                    className="mt-1 w-full rounded border p-2"
                  />
                  {guestTerm.trim().length > 0 && (
                    <ul className="mt-1 max-h-60 overflow-y-auto rounded border">
                      {(guestSearch.data ?? []).slice(0, 8).map((guest) => (
                        <li key={guest.id}>
                          <button
                            type="button"
                            className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                            onClick={() => setSelectedGuest({ id: guest.id, name: guest.name })}
                          >
                            {guest.name}
                          </button>
                        </li>
                      ))}
                      {guestSearch.isLoading && <li className="px-3 py-2 text-sm text-gray-500">Searching…</li>}
                      {guestSearch.data?.length === 0 && (
                        <li className="px-3 py-2 text-sm text-gray-500">No matching guests.</li>
                      )}
                    </ul>
                  )}
                </>
              )}
            </div>

            <label className="block font-medium">
              Activity
              <select
                value={activityType}
                onChange={(event) => setActivityType(event.target.value)}
                className="mt-1 w-full rounded border p-2"
              >
                {activityTypes.map((activity) => (
                  <option key={activity}>{activity}</option>
                ))}
              </select>
            </label>

            {date !== todayIsoDate() && (
              <p className="text-sm text-gray-500">New attendance is recorded for today.</p>
            )}

            <button
              type="submit"
              disabled={!selectedGuest || record.isPending}
              className="w-full rounded bg-blue-600 p-2 text-white disabled:opacity-50"
            >
              {record.isPending ? "Saving…" : "Record attendance"}
            </button>

            {record.isSuccess && (
              <p role="status" className="text-sm text-green-600">
                Attendance recorded.
              </p>
            )}
            {record.isError && (
              <p role="alert" className="text-sm text-red-600">
                Unable to record attendance.
              </p>
            )}
          </form>
        </section>

        {/* Attendance on date */}
        <section className="rounded-lg border border-gray-200 bg-white p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Attendance on</h2>
            <input
              type="date"
              value={date}
              max={todayIsoDate()}
              aria-label="Attendance date"
              onChange={(event) => setDate(event.target.value)}
              className="rounded border p-2"
            />
          </div>

          {dayQuery.isPending && <p className="text-sm text-gray-500">Loading…</p>}
          {dayQuery.isError && <p className="text-sm text-red-600">Unable to load attendance.</p>}

          {dayQuery.data && (
            <>
              {records.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-2">
                  {sortedCounts.map(([type, count]) => (
                    <span key={type} className="rounded-full bg-gray-100 px-3 py-1 text-sm">
                      {type} · {count}
                    </span>
                  ))}
                </div>
              )}

              {records.length === 0 ? (
                <p className="text-sm text-gray-500">No attendance recorded on this day.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="py-2 pr-4">Time</th>
                      <th className="py-2 pr-4">Guest</th>
                      <th className="py-2">Activity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((entry) => (
                      <tr key={entry.id} className="border-b last:border-0">
                        <td className="py-2 pr-4">{entry.recordedAt.slice(11, 16)}</td>
                        <td className="py-2 pr-4">
                          <Link
                            to="/guests/$guestId"
                            params={{ guestId: String(entry.guestId) }}
                            search={{ from: undefined }}
                            className="text-blue-600 hover:underline"
                          >
                            {entry.guestName}
                          </Link>
                        </td>
                        <td className="py-2">{entry.activityType}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
