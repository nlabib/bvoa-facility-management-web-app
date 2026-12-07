import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Reservation } from "../../api/reservationApi";
import { getGuestActivities, recordActivity, removeActivity } from "../../api/activityApi";
import { getActiveAttendanceEvents } from "../../api/eventApi";
import { displayDate, today } from "./workflow";

export function GuestListAttendancePanel({
  reservation,
  serviceDate,
  onClose,
}: {
  reservation: Reservation;
  serviceDate: string;
  onClose: () => void;
}) {
  const guestId = reservation.listedGuestId;
  const queryClient = useQueryClient();
  const [pendingChanges, setPendingChanges] = useState<Record<string, boolean>>({});
  const [confirmUnmarks, setConfirmUnmarks] = useState(false);
  const {
    data: activities,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["activities", guestId],
    queryFn: () => getGuestActivities(guestId!),
    enabled: guestId !== null,
  });
  const attendanceEvents = useQuery({
    queryKey: ["active-attendance-events", serviceDate],
    queryFn: () => getActiveAttendanceEvents(serviceDate),
  });
  const recordedActivitiesByType = new Map(
    (activities ?? [])
      .filter((activity) => activity.recordedAt.slice(0, 10) === serviceDate)
      .map((activity) => [activity.activityType.toLocaleLowerCase(), activity]),
  );
  const save = useMutation({
    mutationFn: async () => {
      await Promise.all(
        Object.entries(pendingChanges).map(([type, attended]) => {
          const existing = recordedActivitiesByType.get(type);
          const event = attendanceEvents.data?.find(
            (item) => item.name.toLocaleLowerCase() === type,
          );
          return attended
            ? recordActivity(guestId!, event!.name, serviceDate)
            : removeActivity(existing!.id);
        }),
      );
    },
    onSuccess: () => {
      setPendingChanges({});
      setConfirmUnmarks(false);
      queryClient.invalidateQueries({ queryKey: ["activities"] });
      onClose();
    },
  });

  if (guestId === null)
    return (
      <section className="guest-list-notes">
        <div className="guest-list-panel-header">
          <h2
            id="event-attendance-title"
            className="guest-list-panel-title"
          >
            Event Attendance: {reservation.requestedName}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="guest-list-panel-close"
          >
            Close
          </button>
        </div>
        <p className="attendance-message attendance-message--muted">
          No guest is linked to this reservation.
        </p>
      </section>
    );

  const canLog = serviceDate === today;
  const hasChanges = Object.keys(pendingChanges).length > 0;
  const unmarkedTypes = Object.entries(pendingChanges)
    .filter(([, attended]) => !attended)
    .map(([type]) => type);
  const unmarkedLabels = unmarkedTypes.map(
    (type) =>
      attendanceEvents.data?.find((event) => event.name.toLocaleLowerCase() === type)?.name ?? type,
  );
  const isAttended = (type: string) =>
    pendingChanges[type.toLocaleLowerCase()] ??
    recordedActivitiesByType.has(type.toLocaleLowerCase());
  const toggleAttendance = (type: string) => {
    const normalizedType = type.toLocaleLowerCase();
    const originallyAttended = recordedActivitiesByType.has(normalizedType);
    const nextAttended = !isAttended(type);
    setPendingChanges((changes) => {
      const next = { ...changes };
      if (nextAttended === originallyAttended) delete next[normalizedType];
      else next[normalizedType] = nextAttended;
      return next;
    });
  };
  const requestSave = () => (unmarkedTypes.length > 0 ? setConfirmUnmarks(true) : save.mutate());

  return (
    <section className="guest-list-notes">
      <div className="guest-list-panel-header">
        <h2
          id="event-attendance-title"
          className="guest-list-panel-title"
        >
          Event Attendance: {reservation.requestedName}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="guest-list-panel-close"
        >
          Close
        </button>
      </div>
      <p className="attendance-message">
        {canLog
          ? `Choose attendance for ${displayDate(serviceDate)}:`
          : "Attendance can only be edited on today's Guest List."}
      </p>
      {attendanceEvents.data?.length === 0 && (
        <p className="attendance-message attendance-message--compact attendance-message--muted">
          No events are scheduled for this date.
        </p>
      )}
      <div className="attendance-events">
        {(attendanceEvents.data ?? []).map((event) => {
          const attended = isAttended(event.name);
          return (
            <button
              key={event.id}
              type="button"
              disabled={!canLog || save.isPending}
              onClick={() => toggleAttendance(event.name)}
              className={`attendance-event${attended ? " attendance-event--attended" : ""}`}
              title={
                attended
                  ? "Marked attended; click to unmark"
                  : "Not attended; click to mark attended"
              }
            >
              {attended ? `✓ ${event.name} (attended)` : `✕ ${event.name} (not attended)`}
            </button>
          );
        })}
      </div>
      {isLoading && <p className="attendance-message attendance-message--muted">Loading…</p>}
      {isError && <p className="ui-feedback-error">Could not load attendance.</p>}
      {save.isError && (
        <p className="ui-feedback-error">Could not save attendance changes. Please try again.</p>
      )}
      <div className="attendance-confirmation-space">
        {confirmUnmarks && (
          <section
            className="attendance-confirmation"
            aria-live="polite"
          >
            <p>
              Unmark {reservation.requestedName} from {unmarkedLabels.join(", ")}?
            </p>
            <p className="attendance-confirmation__detail">
              This removes the selected attendance record{unmarkedTypes.length === 1 ? "" : "s"}.
            </p>
            <div className="attendance-confirmation__actions">
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => setConfirmUnmarks(false)}
                className="guest-list-cancel-button"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate()}
                className="guest-list-danger-button"
              >
                {save.isPending ? "Saving…" : "Unmark and save"}
              </button>
            </div>
          </section>
        )}
      </div>
      <div className="attendance-save">
        <button
          type="button"
          disabled={!hasChanges || save.isPending || confirmUnmarks}
          onClick={requestSave}
          className="guest-list-primary-button"
        >
          {save.isPending ? "Saving…" : "Save Changes"}
        </button>
      </div>
    </section>
  );
}
