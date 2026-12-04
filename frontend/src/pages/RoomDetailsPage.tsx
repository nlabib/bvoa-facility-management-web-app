import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import axios from "axios";
import { Pencil, Trash2, X } from "lucide-react";
import {
  assignGuestToRoom,
  deleteRoom,
  getRoomAssignmentCandidates,
  getRoomDetails,
} from "../api/roomApi";
import type { RoomAssignmentCandidate, RoomGuest } from "../api/roomApi";
import { getAdminAccess } from "../api/adminAccessApi";
import { updateRoomAssignmentCache } from "../hooks/roomAssignmentCache";
import { RoomFormModal } from "../components/rooms/RoomFormModal";
import { formatStatus } from "../features/guest-list/workflow";
import { GUEST_SEARCH_RESULT_LIMIT } from "../features/guests/guestApi";
import "./rooms.css";

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? fallback;
  }
  return fallback;
}

function AssignGuestModal({
  roomId,
  roomName,
  onClose,
}: {
  roomId: number;
  roomName: string;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const candidates = useQuery({
    queryKey: ["room-assignment-candidates", roomId],
    queryFn: () => getRoomAssignmentCandidates(roomId),
  });
  const assign = useMutation({
    mutationFn: (guest: RoomAssignmentCandidate) => assignGuestToRoom(guest.reservationId, roomId),
    onSuccess: async (_data, guest) => {
      updateRoomAssignmentCache(queryClient, {
        reservationId: guest.reservationId,
        guestId: guest.guestId,
        guestName: guest.name,
        gender: null,
        status: guest.status,
        serviceDate: guest.serviceDate,
        previousRoomId: guest.currentRoomId,
        roomId,
        roomName,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reservations"] }),
        queryClient.invalidateQueries({ queryKey: ["room"] }),
        queryClient.invalidateQueries({ queryKey: ["rooms"] }),
        queryClient.invalidateQueries({ queryKey: ["room-assignment-candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["guests"] }),
      ]);
      onClose();
    },
  });
  const searchTerm = search.trim().toLocaleLowerCase();
  const matchingCandidates = (candidates.data ?? []).filter((guest) =>
    guest.name.toLocaleLowerCase().includes(searchTerm),
  );
  const filteredCandidates = matchingCandidates.slice(0, GUEST_SEARCH_RESULT_LIMIT);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-room-title"
        className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2
              id="assign-room-title"
              className="text-xl font-semibold"
            >
              Assign a Guest
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Choose a checked-in guest. You can move them from another room.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded p-1 hover:bg-gray-100"
          >
            <X size={20} />
          </button>
        </div>

        {candidates.isPending && (
          <p className="py-4 text-sm text-gray-500">Loading checked-in guests…</p>
        )}
        {candidates.isError && (
          <p
            role="alert"
            className="py-4 text-sm text-red-600"
          >
            {getErrorMessage(candidates.error, "Could not load checked-in guests.")}
          </p>
        )}
        {candidates.isSuccess && candidates.data.length > 0 && (
          <label
            className="mb-3 block text-sm font-medium text-gray-700"
            htmlFor="room-guest-search"
          >
            Search checked-in guests
            <input
              id="room-guest-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by guest name"
              className="mt-1 h-10 w-full rounded-md border px-3 font-normal"
              autoFocus
            />
          </label>
        )}
        {candidates.isSuccess && candidates.data.length === 0 && (
          <p className="rounded border bg-gray-50 p-4 text-sm text-gray-600">
            There are no checked-in guests for the current service date.
          </p>
        )}
        {candidates.isSuccess && filteredCandidates.length === 0 && candidates.data.length > 0 && (
          <p className="rounded border bg-gray-50 p-4 text-sm text-gray-600">
            No checked-in guests match “{search}”.
          </p>
        )}
        {candidates.isSuccess && filteredCandidates.length > 0 && (
          <ul className="max-h-80 divide-y overflow-y-auto rounded border">
            {filteredCandidates.map((guest) => (
              <li
                key={guest.reservationId}
                className="flex items-center justify-between gap-3 p-3"
              >
                <div>
                  <p className="font-medium text-gray-900">{guest.name}</p>
                  <p className="text-xs text-gray-500">
                    {guest.currentRoomName
                      ? `Currently in ${guest.currentRoomName}`
                      : formatStatus(guest.status)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={assign.isPending || guest.currentRoomId === roomId}
                  onClick={() => assign.mutate(guest)}
                  className="shrink-0 rounded bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {guest.currentRoomId === roomId
                    ? "Assigned here"
                    : guest.currentRoomId
                      ? "Move here"
                      : "Assign"}
                </button>
              </li>
            ))}
          </ul>
        )}
        {candidates.isSuccess && matchingCandidates.length > GUEST_SEARCH_RESULT_LIMIT && (
          <p className="mt-2 text-xs text-gray-500">
            Showing {GUEST_SEARCH_RESULT_LIMIT} of {matchingCandidates.length} guests. Type more of
            the name to narrow the list.
          </p>
        )}
        {assign.isError && (
          <p
            role="alert"
            className="mt-3 text-sm text-red-600"
          >
            {getErrorMessage(assign.error, "Could not assign the guest to this room.")}
          </p>
        )}
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border px-4 py-2 text-sm hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </section>
    </div>
  );
}

export default function RoomDetailsPage() {
  const params = useParams({ strict: false });
  const navigate = useNavigate();
  const roomId = Number(params.roomId);
  const validRoomId = Number.isSafeInteger(roomId) && roomId > 0;
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [guestToUnassign, setGuestToUnassign] = useState<RoomGuest | null>(null);
  const queryClient = useQueryClient();
  const room = useQuery({
    queryKey: ["room", roomId],
    queryFn: () => getRoomDetails(roomId),
    enabled: validRoomId,
  });
  const access = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });
  const removeRoom = useMutation({
    mutationFn: () => deleteRoom(roomId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rooms"] }),
        queryClient.invalidateQueries({ queryKey: ["room"] }),
      ]);
      await navigate({ to: "/rooms" });
    },
  });
  const unassign = useMutation({
    mutationFn: (guest: RoomGuest) => assignGuestToRoom(guest.reservationId, null),
    onSuccess: async (_data, guest) => {
      updateRoomAssignmentCache(queryClient, {
        reservationId: guest.reservationId,
        guestId: guest.guestId,
        guestName: guest.name,
        gender: guest.gender,
        status: guest.status,
        serviceDate: guest.serviceDate,
        previousRoomId: roomId,
        roomId: null,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reservations"] }),
        queryClient.invalidateQueries({ queryKey: ["room"] }),
        queryClient.invalidateQueries({ queryKey: ["rooms"] }),
        queryClient.invalidateQueries({ queryKey: ["room-assignment-candidates"] }),
        queryClient.invalidateQueries({ queryKey: ["guests"] }),
      ]);
      setGuestToUnassign(null);
    },
  });

  return (
    <main className="rooms-page">
      <Link
        to="/rooms"
        className="room-details__back-link"
      >
        ← Back to rooms
      </Link>

      {room.isPending && <p className="rooms-page__status">Loading room…</p>}
      {!validRoomId && (
        <p
          role="alert"
          className="rooms-page__error"
        >
          Invalid room ID.
        </p>
      )}
      {room.isError && (
        <p
          role="alert"
          className="rooms-page__error"
        >
          {getErrorMessage(room.error, "Could not load this room.")}
        </p>
      )}
      {room.isSuccess && (
        <>
          <header className="room-details__header">
            <div>
              <h1 className="room-details__title">{room.data.name}</h1>
              <p className="room-details__intro">Room details and guests currently staying here.</p>
            </div>
            <div className="room-details__actions">
              {access.data?.canConfigureFacility && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditOpen(true)}
                    className="room-details__edit-button"
                  >
                    <Pencil size={16} />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      removeRoom.reset();
                      setIsDeleteOpen(true);
                    }}
                    className="room-details__delete-button"
                  >
                    <Trash2 size={16} />
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAssignOpen(true)}
                    className="room-details__assign-button"
                  >
                    Assign guest
                  </button>
                </>
              )}
            </div>
          </header>

          <section
            aria-label="Room information"
            className="room-details__info"
          >
            <div>
              <h2 className="room-details__metric-label">Room ID</h2>
              <p className="room-details__metric-value">{room.data.id}</p>
            </div>
            <div>
              <h2 className="room-details__metric-label">Gender</h2>
              <p className="room-details__metric-value">{room.data.gender ?? "Unspecified"}</p>
            </div>
            <div>
              <h2 className="room-details__metric-label">Capacity</h2>
              <p className="room-details__metric-value">
                {room.data.guests.length} / {room.data.capacity ?? "Not set"}
              </p>
            </div>
          </section>

          <section className="room-details__guests">
            <h2 className="room-details__section-title">Guests Currently Staying</h2>
            {room.data.guests.length === 0 ? (
              <p className="room-details__empty">
                No guests are currently assigned to this room. Room assignment is optional.
              </p>
            ) : (
              <div className="rooms-table-wrap">
                <table className="rooms-table">
                  <thead>
                    <tr>
                      <th scope="col">Guest</th>
                      <th scope="col">Gender</th>
                      <th scope="col">Stay Status</th>
                      {access.data?.canConfigureFacility && <th scope="col">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {room.data.guests.map((guest) => (
                      <tr key={guest.reservationId}>
                        <td className="rooms-table__name">
                          <Link
                            to="/guests/$guestId"
                            params={{ guestId: String(guest.guestId) }}
                            search={{ from: "guest-list" }}
                            className="room-details__guest-link"
                          >
                            View {guest.name}
                          </Link>
                        </td>
                        <td className="rooms-table__text">{guest.gender ?? "Not specified"}</td>
                        <td className="rooms-table__text">{formatStatus(guest.status)}</td>
                        {access.data?.canConfigureFacility && (
                          <td>
                            <button
                              type="button"
                              disabled={unassign.isPending}
                              onClick={() => {
                                unassign.reset();
                                setGuestToUnassign(guest);
                              }}
                              className="room-details__remove-button"
                            >
                              Remove from room
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {isAssignOpen && room.data && (
        <AssignGuestModal
          roomId={roomId}
          roomName={room.data.name}
          onClose={() => setIsAssignOpen(false)}
        />
      )}
      {isEditOpen && room.data && (
        <RoomFormModal
          room={room.data}
          onClose={() => setIsEditOpen(false)}
        />
      )}
      {guestToUnassign && (
        <div className="room-dialog-overlay">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-from-room-title"
            className="room-dialog"
          >
            <h2
              id="remove-from-room-title"
              className="room-dialog__title"
            >
              Remove {guestToUnassign.name} from this room?
            </h2>
            <p className="room-dialog__copy">
              This removes their current room assignment. It does not remove them from the guest
              list or change their stay status.
            </p>
            {unassign.isError && (
              <p
                role="alert"
                className="room-dialog__copy room-modal__error"
              >
                {getErrorMessage(unassign.error, "Could not remove the guest from this room.")}
              </p>
            )}
            <div className="room-dialog__actions">
              <button
                type="button"
                disabled={unassign.isPending}
                onClick={() => setGuestToUnassign(null)}
                className="room-dialog__button"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={unassign.isPending}
                onClick={() => unassign.mutate(guestToUnassign)}
                className="room-dialog__button room-dialog__button--danger"
              >
                {unassign.isPending ? "Removing…" : "Remove from room"}
              </button>
            </div>
          </section>
        </div>
      )}
      {isDeleteOpen && room.data && (
        <div className="room-dialog-overlay">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-room-title"
            className="room-dialog"
          >
            <h2
              id="delete-room-title"
              className="room-dialog__title"
            >
              Delete {room.data.name}?
            </h2>
            <p className="room-dialog__copy">
              This permanently deletes the room. Rooms with linked beds or guest stays cannot be
              deleted.
            </p>
            {removeRoom.isError && (
              <p
                role="alert"
                className="room-dialog__copy room-modal__error"
              >
                {getErrorMessage(removeRoom.error, "Could not delete the room.")}
              </p>
            )}
            <div className="room-dialog__actions">
              <button
                type="button"
                disabled={removeRoom.isPending}
                onClick={() => setIsDeleteOpen(false)}
                className="room-dialog__button"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removeRoom.isPending}
                onClick={() => removeRoom.mutate()}
                className="room-dialog__button room-dialog__button--danger"
              >
                {removeRoom.isPending ? "Deleting…" : "Delete room"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
