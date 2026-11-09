import { useState, type SubmitEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { activityTypes, displayActivityType, getActivitiesOn, recordActivity, removeActivity, type ActivityRecord } from "../api/activityApi";
import { formatGuestSearchName } from "../api/guestDisplay";
import { getActiveSuspensions } from "../api/suspensionApi";
import { useGuestSearch } from "../hooks/useGuests";
import { UnmarkAttendanceDialog } from "../features/guest-list/GuestListDialogs";
import "../features/guest-list/guest-list.css";
import { currentServiceDate } from "../features/guest-list/workflow";
import { ActivityAttendanceTable } from "../features/activities/ActivityAttendanceTable";
import { formatActivityGuestName } from "../features/activities/activityDisplay";

export default function ActivityLogPage() {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(currentServiceDate());
  const [activityType, setActivityType] = useState(activityTypes[0]);
  const [guestTerm, setGuestTerm] = useState("");
  const [selectedGuest, setSelectedGuest] = useState<{ id: number; name: string } | null>(null);
  const [attendanceRemovalCandidate, setAttendanceRemovalCandidate] = useState<ActivityRecord | null>(null);
  const [activityFilters, setActivityFilters] = useState<string[]>([]);
  const latestAvailableDate = currentServiceDate();

  const dayQuery = useQuery({
    queryKey: ["activities", "day", date],
    queryFn: () => getActivitiesOn(date),
  });

  const guestSearch = useGuestSearch(
    guestTerm.trim(),
    guestTerm.trim().length > 0 && selectedGuest === null,
  );
  const searchedGuests = guestSearch.data ?? [];
  const searchedGuestIds = searchedGuests.map((guest) => guest.id);
  const activeSuspensions = useQuery({
    queryKey: ["suspensions", "active", searchedGuestIds],
    queryFn: () => getActiveSuspensions(searchedGuestIds),
    enabled: searchedGuestIds.length > 0,
  });
  const suspendedGuestIds = new Set((activeSuspensions.data ?? []).map((suspension) => suspension.guestId));

  const record = useMutation({
    mutationFn: () => recordActivity(selectedGuest!.id, activityType, date),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activities"] });
      setSelectedGuest(null);
      setGuestTerm("");
    },
  });

  const unrecord = useMutation({
    mutationFn: removeActivity,
    onSuccess: () => {
      setAttendanceRemovalCandidate(null);
      queryClient.invalidateQueries({ queryKey: ["activities"] });
    },
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    record.mutate();
  }

  function handleUnmark(entry: ActivityRecord) {
    setAttendanceRemovalCandidate(entry);
  }

  const records = dayQuery.data ?? [];
  const alreadyRecorded = new Set(
    records
      .filter((record) => record.guestId === selectedGuest?.id)
      .map((record) => record.activityType.toLocaleLowerCase()),
  );
  const selectedActivityAlreadyRecorded = alreadyRecorded.has(activityType.toLocaleLowerCase());
  const counts = records.reduce<Map<string, number>>((map, r) => {
    const type = displayActivityType(r.activityType);
    map.set(type, (map.get(type) ?? 0) + 1);
    return map;
  }, new Map());
  const sortedCounts = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const visibleRecords = activityFilters.length === 0
    ? records
    : records.filter((record) => activityFilters.includes(displayActivityType(record.activityType)));

  function toggleActivityFilter(activity: string) {
    setActivityFilters((filters) => filters.includes(activity)
      ? filters.filter((filter) => filter !== activity)
      : [...filters, activity]);
  }

  return (
    <main className="w-full max-w-5xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Activities &amp; Events</h1>
      <p className="text-gray-600">
        Record attendance and review what happened on any available Guest List date. Attendance can also be logged from the Guest List.
      </p>
      <p className="text-sm text-gray-500">The selected Attendance date controls both the displayed records and new attendance.</p>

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
                    className="min-h-10 rounded border border-blue-300 px-3 text-sm font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    onClick={() => {
                      setSelectedGuest(null);
                      setGuestTerm("");
                    }}
                  >
                    Change Guest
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
                      {searchedGuests.slice(0, 8).map((guest) => (
                        <li key={guest.id}>
                          <button
                            type="button"
                            className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                            onClick={() => setSelectedGuest({ id: guest.id, name: formatGuestSearchName(guest) })}
                          >
                            {formatGuestSearchName(guest)}{suspendedGuestIds.has(guest.id) ? " (Currently suspended)" : ""}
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
                  <option
                    key={activity}
                    value={activity}
                    disabled={alreadyRecorded.has(activity.toLocaleLowerCase())}
                  >
                    {activity}{alreadyRecorded.has(activity.toLocaleLowerCase()) ? " ✓ (attended)" : ""}
                  </option>
                ))}
              </select>
            </label>

            {selectedGuest && selectedActivityAlreadyRecorded && (
              <p className="text-sm text-amber-700">This attendance was already recorded for this date.</p>
            )}

            <button
              type="submit"
              disabled={!selectedGuest || selectedActivityAlreadyRecorded || record.isPending}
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
              max={latestAvailableDate}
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
                <div className="mb-4">
                  <p className="mb-2 text-sm text-gray-600">Filter attendance by event — select one or more event counts.</p>
                  <div className="flex flex-wrap gap-2">
                  {sortedCounts.map(([type, count]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => toggleActivityFilter(type)}
                      aria-pressed={activityFilters.includes(type)}
                      className={`rounded-full px-3 py-1 text-sm ${activityFilters.includes(type) ? "bg-blue-600 text-white" : "bg-gray-100 hover:bg-gray-200"}`}
                    >
                      {type} · {count}
                    </button>
                  ))}
                  <button type="button" onClick={() => setActivityFilters([])} disabled={activityFilters.length === 0} aria-hidden={activityFilters.length === 0} tabIndex={activityFilters.length === 0 ? -1 : undefined} className={`min-h-9 rounded border border-blue-300 bg-white px-3 text-sm font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${activityFilters.length === 0 ? "invisible" : ""}`}>Clear filters</button>
                  </div>
                </div>
              )}

              {visibleRecords.length === 0 ? (
                <p className="text-sm text-gray-500">{records.length === 0 ? "No attendance recorded on this day." : "No attendance matches the selected events."}</p>
              ) : (
                <ActivityAttendanceTable records={visibleRecords} removing={unrecord.isPending} onUnmark={handleUnmark} />
              )}
            </>
          )}
        </section>
      </div>
      {attendanceRemovalCandidate && <UnmarkAttendanceDialog guestName={formatActivityGuestName(attendanceRemovalCandidate)} activityType={displayActivityType(attendanceRemovalCandidate.activityType)} pending={unrecord.isPending} isError={unrecord.isError} onCancel={() => setAttendanceRemovalCandidate(null)} onConfirm={() => unrecord.mutate(attendanceRemovalCandidate.id)} />}
    </main>
  );
}
