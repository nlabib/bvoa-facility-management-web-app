import { useState, type SubmitEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createFacilityEvent,
  deleteFacilityEvent,
  getFacilityEvents,
  updateFacilityEvent,
  type FacilityEvent,
  type FacilityEventInput,
} from "../../api/eventApi";
import { formatTime } from "../../lib/dates";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const blankEvent = (): FacilityEventInput => ({
  name: "",
  active: true,
  daysOfWeek: [],
  attendanceMode: "MANUAL",
  scheduledTime: null,
});

function EventForm({
  initial,
  submitLabel,
  onSubmit,
  pending,
  onCancel,
}: {
  initial: FacilityEventInput;
  submitLabel: string;
  onSubmit: (event: FacilityEventInput) => void;
  pending: boolean;
  onCancel?: () => void;
}) {
  const [event, setEvent] = useState(initial);
  const toggleDay = (day: number) =>
    setEvent((current) => ({
      ...current,
      daysOfWeek: current.daysOfWeek.includes(day)
        ? current.daysOfWeek.filter((value) => value !== day)
        : [...current.daysOfWeek, day].sort(),
    }));
  const submit = (form: SubmitEvent<HTMLFormElement>) => {
    form.preventDefault();
    onSubmit({
      ...event,
      name: event.name.trim(),
      scheduledTime: event.attendanceMode === "AUTOMATIC" ? event.scheduledTime : null,
    });
  };
  return (
    <form
      onSubmit={submit}
      className="admin-events__form"
    >
      <label className="admin-config-label">
        Event Name
        <input
          required
          value={event.name}
          onChange={(e) => setEvent({ ...event, name: e.target.value })}
          className="admin-config-input"
        />
      </label>
      <label className="admin-config-label">
        Status
        <select
          value={event.active ? "active" : "inactive"}
          onChange={(e) => setEvent({ ...event, active: e.target.value === "active" })}
          className="admin-config-input"
        >
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </label>
      <fieldset>
        <legend className="admin-config-label">Repeats On</legend>
        <div className="admin-events__days">
          {weekdays.map((day, index) => (
            <label key={day}>
              <input
                type="checkbox"
                checked={event.daysOfWeek.includes(index)}
                onChange={() => toggleDay(index)}
              />{" "}
              {day}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="admin-config-label">
        Attendance
        <select
          value={event.attendanceMode}
          onChange={(e) =>
            setEvent({
              ...event,
              attendanceMode: e.target.value as FacilityEventInput["attendanceMode"],
              scheduledTime: e.target.value === "MANUAL" ? null : event.scheduledTime,
            })
          }
          className="admin-config-input"
        >
          <option value="MANUAL">Manual — Staff Mark Each Guest</option>
          <option value="AUTOMATIC">Automatic — Mark Checked-In / Overflow Guests</option>
        </select>
      </label>
      {event.attendanceMode === "AUTOMATIC" && (
        <label className="admin-config-label">
          Event Time
          <input
            required
            type="time"
            value={event.scheduledTime ?? ""}
            onChange={(e) => setEvent({ ...event, scheduledTime: e.target.value || null })}
            className="admin-config-input"
          />
        </label>
      )}
      <div className="admin-events__actions">
        <button
          disabled={
            pending ||
            !event.name.trim() ||
            event.daysOfWeek.length === 0 ||
            (event.attendanceMode === "AUTOMATIC" && !event.scheduledTime)
          }
          className="admin-config-button admin-config-button--save"
        >
          {pending ? "Saving…" : submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="admin-config-button admin-config-button--add"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export default function EventManagement() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<FacilityEvent | null>(null);
  const events = useQuery({ queryKey: ["facility-events"], queryFn: getFacilityEvents });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["facility-events"] });
  const create = useMutation({ mutationFn: createFacilityEvent, onSuccess: refresh });
  const update = useMutation({
    mutationFn: ({ id, event }: { id: number; event: FacilityEventInput }) =>
      updateFacilityEvent(id, event),
    onSuccess: () => {
      setEditing(null);
      refresh();
    },
  });
  const remove = useMutation({ mutationFn: deleteFacilityEvent, onSuccess: refresh });
  return (
    <section className="admin-config-section">
      <h2 className="admin-config-section__title">Events</h2>
      <p className="admin-config-section__description">
        Create recurring events, including Breakfast and Dinner. Automatic events mark every
        checked-in or overflow guest at the configured time; manual events appear in attendance
        controls for staff.
      </p>
      <EventForm
        initial={blankEvent()}
        submitLabel="Add Event"
        onSubmit={(event) => create.mutate(event)}
        pending={create.isPending}
      />
      {events.isPending && <p className="admin-page__muted">Loading events…</p>}
      {events.isError && <p className="admin-page__error">Could not load events.</p>}
      <div className="admin-events__list">
        {events.data?.map((event) => (
          <article
            key={event.id}
            className="admin-events__item"
          >
            {editing?.id === event.id ? (
              <EventForm
                initial={editing}
                submitLabel="Save Event"
                onSubmit={(input) => update.mutate({ id: event.id, event: input })}
                pending={update.isPending}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <>
                <div>
                  <strong>{event.name}</strong>
                  <p className="admin-page__muted">
                    {event.active ? "Active" : "Inactive"} ·{" "}
                    {event.daysOfWeek.map((day) => weekdays[day]).join(", ")} ·{" "}
                    {event.attendanceMode === "AUTOMATIC"
                      ? `Automatic at ${formatTime(event.scheduledTime)}`
                      : "Manual attendance"}
                  </p>
                </div>
                <div className="admin-events__actions">
                  <button
                    type="button"
                    onClick={() => setEditing(event)}
                    className="admin-config-button admin-config-button--add"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(`Delete ${event.name}? Existing attendance history is kept.`)
                      )
                        remove.mutate(event.id);
                    }}
                    disabled={remove.isPending}
                    className="admin-config-button admin-config-button--remove"
                  >
                    Delete
                  </button>
                </div>
              </>
            )}
          </article>
        ))}
        {events.data?.length === 0 && <p className="admin-page__muted">No events yet.</p>}
      </div>
      {(create.isError || update.isError || remove.isError) && (
        <p className="admin-page__error">Could not save the event. Check its name and schedule.</p>
      )}
    </section>
  );
}
