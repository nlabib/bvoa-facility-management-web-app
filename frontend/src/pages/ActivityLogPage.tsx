import { useState, type SubmitEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  displayActivityType,
  getActivitiesOn,
  guestHasAttendancePresence,
  recordActivity,
  removeActivity,
  type ActivityRecord,
} from "../api/activityApi";
import { getActiveAttendanceEvents } from "../api/eventApi";
import { formatGuestSearchName } from "../api/guestDisplay";
import { getActiveSuspensions } from "../api/suspensionApi";
import { useGuestSearch } from "../features/guests/useGuests";
import { GUEST_SEARCH_RESULT_LIMIT } from "../features/guests/guestApi";
import { UnmarkAttendanceDialog } from "../features/guest-list/GuestListDialogs";
import "../features/guest-list/guest-list.css";
import { currentServiceDate } from "../features/guest-list/workflow";
import { ActivityAttendanceTable } from "../features/activities/ActivityAttendanceTable";
import { formatActivityGuestName } from "../features/activities/activityDisplay";
import { formatDate } from "../lib/dates";
import "../features/activities/activities.css";

export default function ActivityLogPage() {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(currentServiceDate());
  const [activityType, setActivityType] = useState("");
  const [guestTerm, setGuestTerm] = useState("");
  const [selectedGuest, setSelectedGuest] = useState<{ id: number; name: string } | null>(null);
  const [attendanceRemovalCandidate, setAttendanceRemovalCandidate] =
    useState<ActivityRecord | null>(null);
  const [attendanceConfirmation, setAttendanceConfirmation] = useState<{
    guestId: number;
    guestName: string;
    activity: string;
    date: string;
  } | null>(null);
  const [activityFilters, setActivityFilters] = useState<string[]>([]);
  const latestAvailableDate = currentServiceDate();

  const dayQuery = useQuery({
    queryKey: ["activities", "day", date],
    queryFn: () => getActivitiesOn(date),
  });
  const attendanceEvents = useQuery({
    queryKey: ["active-attendance-events", date],
    queryFn: () => getActiveAttendanceEvents(date),
  });
  const availableEvents = attendanceEvents.data ?? [];
  const presence = useQuery({
    queryKey: ["attendance-presence", selectedGuest?.id, date],
    queryFn: () => guestHasAttendancePresence(selectedGuest!.id, date),
    enabled: selectedGuest !== null && !!date,
    staleTime: 0,
  });
  const selectedActivityType = availableEvents.some((event) => event.name === activityType)
    ? activityType
    : (availableEvents[0]?.name ?? "");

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
  const suspendedGuestIds = new Set(
    (activeSuspensions.data ?? []).map((suspension) => suspension.guestId),
  );

  const record = useMutation({
    mutationFn: (input: { guestId: number; activity: string; date: string }) =>
      recordActivity(input.guestId, input.activity, input.date),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activities"] });
      setSelectedGuest(null);
      setGuestTerm("");
      setAttendanceConfirmation(null);
    },
  });

  const unrecord = useMutation({
    mutationFn: removeActivity,
    onSuccess: () => {
      setAttendanceRemovalCandidate(null);
      queryClient.invalidateQueries({ queryKey: ["activities"] });
    },
  });

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedGuest || !selectedActivityType) return;
    const input = {
      guestId: selectedGuest.id,
      guestName: selectedGuest.name,
      activity: selectedActivityType,
      date,
    };
    const result = await presence.refetch();
    if (result.isError || result.data === undefined) return;
    if (result.data) record.mutate(input);
    else setAttendanceConfirmation(input);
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
  const selectedActivityAlreadyRecorded = alreadyRecorded.has(
    selectedActivityType.toLocaleLowerCase(),
  );
  const counts = records.reduce<Map<string, number>>((map, r) => {
    const type = displayActivityType(r.activityType);
    map.set(type, (map.get(type) ?? 0) + 1);
    return map;
  }, new Map());
  const sortedCounts = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const visibleRecords =
    activityFilters.length === 0
      ? records
      : records.filter((record) =>
          activityFilters.includes(displayActivityType(record.activityType)),
        );

  function toggleActivityFilter(activity: string) {
    setActivityFilters((filters) =>
      filters.includes(activity)
        ? filters.filter((filter) => filter !== activity)
        : [...filters, activity],
    );
  }

  return (
    <main className="activities-page">
      <h1 className="activities-page__title">Activities &amp; Events</h1>
      <p className="activities-page__intro">
        Record attendance and review what happened on any available Guest List date. Attendance can
        also be logged from the Guest List.
      </p>
      <p className="activities-page__hint">
        The selected Attendance date controls both the displayed records and new attendance.
      </p>

      <div className="activities-layout">
        {/* Record attendance */}
        <section className="activities-panel">
          <h2 className="activities-panel__title">Record Attendance</h2>
          <form
            onSubmit={handleSubmit}
            className="activities-form"
          >
            <div>
              <label
                htmlFor="activity-guest-search"
                className="activities-label"
              >
                Guest
              </label>
              {selectedGuest ? (
                <div className="activities-selected-guest">
                  <span className="activities-selected-guest__name">{selectedGuest.name}</span>
                  <button
                    type="button"
                    className="activities-change-guest"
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
                    className="activities-input"
                  />
                  {guestTerm.trim().length > 0 && (
                    <ul className="activities-search-results">
                      {searchedGuests.map((guest) => (
                        <li key={guest.id}>
                          <button
                            type="button"
                            className="activities-search-result"
                            onClick={() =>
                              setSelectedGuest({ id: guest.id, name: formatGuestSearchName(guest) })
                            }
                          >
                            {formatGuestSearchName(guest)}
                            {suspendedGuestIds.has(guest.id) ? " (Currently suspended)" : ""}
                          </button>
                        </li>
                      ))}
                      {guestSearch.isLoading && (
                        <li className="activities-search-message">Searching…</li>
                      )}
                      {guestSearch.data?.length === 0 && (
                        <li className="activities-search-message">No matching guests.</li>
                      )}
                      {guestSearch.data?.length === GUEST_SEARCH_RESULT_LIMIT && (
                        <li className="activities-search-message">
                          Showing the first {GUEST_SEARCH_RESULT_LIMIT} matches. Type more of the
                          name to narrow the list.
                        </li>
                      )}
                    </ul>
                  )}
                </>
              )}
            </div>

            <label className="activities-label">
              Event
              <select
                value={selectedActivityType}
                onChange={(event) => setActivityType(event.target.value)}
                className="activities-select"
              >
                {(attendanceEvents.data ?? []).map((event) => (
                  <option
                    key={event.id}
                    value={event.name}
                    disabled={alreadyRecorded.has(event.name.toLocaleLowerCase())}
                  >
                    {event.name}
                    {alreadyRecorded.has(event.name.toLocaleLowerCase()) ? " ✓ (attended)" : ""}
                  </option>
                ))}
              </select>
            </label>

            {attendanceEvents.data?.length === 0 && (
              <p className="activities-page__warning">
                No events are scheduled for this date. Add one in Admin.
              </p>
            )}

            {selectedGuest && selectedActivityAlreadyRecorded && (
              <p className="activities-page__warning">
                This attendance was already recorded for this date.
              </p>
            )}

            <button
              type="submit"
              disabled={
                !selectedGuest ||
                !selectedActivityType ||
                selectedActivityAlreadyRecorded ||
                record.isPending ||
                presence.isFetching
              }
              className="activities-submit"
            >
              {record.isPending ? "Saving…" : "Record attendance"}
            </button>

            {record.isSuccess && (
              <p
                role="status"
                className="activities-page__success"
              >
                Attendance recorded.
              </p>
            )}
            {record.isError && (
              <p
                role="alert"
                className="activities-page__error"
              >
                Unable to record attendance.
              </p>
            )}
            {presence.isError && (
              <p
                role="alert"
                className="activities-page__error"
              >
                Unable to check the guest's record for this date. Please try again.
              </p>
            )}
          </form>
        </section>

        {/* Attendance on date */}
        <section className="activities-panel activities-panel--attendance">
          <div className="activities-panel__header">
            <h2 className="activities-panel__title">Attendance On</h2>
            <input
              type="date"
              value={date}
              max={latestAvailableDate}
              aria-label="Attendance date"
              onChange={(event) => setDate(event.target.value)}
              className="activities-date-input"
            />
          </div>

          {dayQuery.isPending && <p className="activities-page__loading">Loading…</p>}
          {dayQuery.isError && <p className="activities-page__error">Unable to load attendance.</p>}

          {dayQuery.data && (
            <>
              {records.length > 0 && (
                <div className="activities-filters">
                  <p className="activities-filters__copy">
                    Filter attendance by event — select one or more event counts.
                  </p>
                  <div className="activities-filter-list">
                    {sortedCounts.map(([type, count]) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => toggleActivityFilter(type)}
                        aria-pressed={activityFilters.includes(type)}
                        className={`activities-filter${activityFilters.includes(type) ? " activities-filter--active" : ""}`}
                      >
                        {type} · {count}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setActivityFilters([])}
                      disabled={activityFilters.length === 0}
                      aria-hidden={activityFilters.length === 0}
                      tabIndex={activityFilters.length === 0 ? -1 : undefined}
                      className={`activities-clear-filters${activityFilters.length === 0 ? " activities-clear-filters--hidden" : ""}`}
                    >
                      Clear filters
                    </button>
                  </div>
                </div>
              )}

              {visibleRecords.length === 0 ? (
                <p className="activities-page__empty">
                  {records.length === 0
                    ? "No attendance recorded on this day."
                    : "No attendance matches the selected events."}
                </p>
              ) : (
                <ActivityAttendanceTable
                  records={visibleRecords}
                  removing={unrecord.isPending}
                  onUnmark={handleUnmark}
                />
              )}
            </>
          )}
        </section>
      </div>
      {attendanceRemovalCandidate && (
        <UnmarkAttendanceDialog
          guestName={formatActivityGuestName(attendanceRemovalCandidate)}
          activityType={displayActivityType(attendanceRemovalCandidate.activityType)}
          pending={unrecord.isPending}
          isError={unrecord.isError}
          onCancel={() => setAttendanceRemovalCandidate(null)}
          onConfirm={() => unrecord.mutate(attendanceRemovalCandidate.id)}
        />
      )}
      {attendanceConfirmation && (
        <div
          className="guest-list-dialog-overlay"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="attendance-confirm-title"
          aria-describedby="attendance-confirm-copy"
        >
          <section className="guest-list-dialog">
            <h2
              id="attendance-confirm-title"
              className="guest-list-dialog-title"
            >
              Confirm attendance
            </h2>
            <p
              id="attendance-confirm-copy"
              className="guest-list-dialog-copy"
            >
              {attendanceConfirmation.guestName} is not recorded on the Guest List or as checked in
              for {formatDate(attendanceConfirmation.date)}. Record attendance for{" "}
              {attendanceConfirmation.activity} anyway?
            </p>
            {record.isError && (
              <p
                role="alert"
                className="guest-list-dialog-error"
              >
                Unable to record attendance. Please try again.
              </p>
            )}
            <div className="guest-list-dialog-actions">
              <button
                type="button"
                className="guest-list-cancel-button"
                disabled={record.isPending}
                onClick={() => setAttendanceConfirmation(null)}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className="guest-list-primary-button"
                disabled={record.isPending}
                onClick={() => record.mutate(attendanceConfirmation)}
              >
                {record.isPending ? "Saving…" : "Record attendance"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
