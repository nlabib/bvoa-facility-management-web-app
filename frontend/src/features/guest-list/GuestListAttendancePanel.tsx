import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Reservation } from "../../api/reservationApi";
import { activityTypes, getGuestActivities, recordActivity } from "../../api/activityApi";
import { displayDate, today } from "./workflow";

export function GuestListAttendancePanel({ reservation, serviceDate, onClose }: { reservation: Reservation; serviceDate: string; onClose: () => void }) {
  const guestId = reservation.listedGuestId;
  const queryClient = useQueryClient();

  const { data: activities, isLoading, isError } = useQuery({
    queryKey: ["activities", guestId],
    queryFn: () => getGuestActivities(guestId!),
    enabled: guestId !== null,
  });

  const mutation = useMutation({
    mutationFn: (activityType: string) => recordActivity(guestId!, activityType),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["activities", guestId] }),
  });

  if (guestId === null) {
    return (
      <section className="guest-list-notes">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Event attendance: {reservation.requestedName}</h2>
          <button type="button" onClick={onClose} className="text-sm text-gray-600 hover:underline">Close</button>
        </div>
        <p className="mt-3 text-sm text-gray-500">No guest is linked to this reservation.</p>
      </section>
    );
  }

  const todaysActivities = (activities ?? []).filter((a) => a.recordedAt.slice(0, 10) === serviceDate);
  // Attendance is stamped when it is recorded, so it can only be logged for today's list.
  const canLog = serviceDate === today;

  return (
    <section className="guest-list-notes">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Event attendance: {reservation.requestedName}</h2>
        <button type="button" onClick={onClose} className="text-sm text-gray-600 hover:underline">Close</button>
      </div>
      <p className="mt-3 text-sm text-gray-700">
        {canLog ? `Log attendance for ${displayDate(serviceDate)}:` : "Attendance can only be logged on today's Guest List."}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {activityTypes.map((type) => (
          <button
            key={type}
            type="button"
            disabled={!canLog || mutation.isPending}
            onClick={() => mutation.mutate(type)}
            className="rounded border px-3 py-1 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            {type}
          </button>
        ))}
      </div>
      <h3 className="mt-4 text-sm font-semibold">Recorded on this date</h3>
      {isLoading && <p className="mt-1 text-sm text-gray-500">Loading…</p>}
      {mutation.isError && <p className="mt-1 text-sm text-red-600">Could not record attendance. Please try again.</p>}
      {isError && <p className="mt-1 text-sm text-red-600">Could not load attendance.</p>}
      {!isLoading && !isError && (
        todaysActivities.length === 0 ? (
          <p className="mt-1 text-sm text-gray-500">None yet.</p>
        ) : (
          <ul className="mt-1 text-sm">
            {todaysActivities.map((a) => (
              <li key={a.id}>{a.activityType} at {a.recordedAt.slice(11, 16)}</li>
            ))}
          </ul>
        )
      )}
    </section>
  );
}
