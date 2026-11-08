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

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? fallback;
  }
  return fallback;
}

function AssignGuestModal({
  roomId,
  onClose,
}: {
  roomId: number;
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
  const filteredCandidates = (candidates.data ?? []).filter((guest) =>
    guest.name.toLocaleLowerCase().includes(searchTerm));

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
            <h2 id="assign-room-title" className="text-xl font-semibold">Assign a guest</h2>
            <p className="mt-1 text-sm text-gray-600">Choose a checked-in guest. You can move them from another room.</p>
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

        {candidates.isPending && <p className="py-4 text-sm text-gray-500">Loading checked-in guests…</p>}
        {candidates.isError && (
          <p role="alert" className="py-4 text-sm text-red-600">
            {getErrorMessage(candidates.error, "Could not load checked-in guests.")}
          </p>
        )}
        {candidates.isSuccess && candidates.data.length > 0 && (
          <label className="mb-3 block text-sm font-medium text-gray-700" htmlFor="room-guest-search">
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
              <li key={guest.reservationId} className="flex items-center justify-between gap-3 p-3">
                <div>
                  <p className="font-medium text-gray-900">{guest.name}</p>
                  <p className="text-xs text-gray-500">
                    {guest.currentRoomName
                      ? `Currently in ${guest.currentRoomName}`
                      : guest.status.replaceAll("_", " ")}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={assign.isPending || guest.currentRoomId === roomId}
                  onClick={() => assign.mutate(guest)}
                  className="shrink-0 rounded bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {guest.currentRoomId === roomId ? "Assigned here" : guest.currentRoomId ? "Move here" : "Assign"}
                </button>
              </li>
            ))}
          </ul>
        )}
        {assign.isError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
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
    },
  });

  return (
    <main className="w-full space-y-6 p-6">
      <Link to="/rooms" className="text-sm font-medium text-blue-700 hover:underline">
        ← Back to rooms
      </Link>

      {room.isPending && <p className="text-gray-500">Loading room…</p>}
      {!validRoomId && <p role="alert" className="text-red-600">Invalid room ID.</p>}
      {room.isError && (
        <p role="alert" className="text-red-600">
          {getErrorMessage(room.error, "Could not load this room.")}
        </p>
      )}
      {room.isSuccess && (
        <>
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900">{room.data.name}</h1>
              <p className="mt-1 text-sm text-gray-600">Room details and guests currently staying here.</p>
            </div>
            <div className="flex items-center gap-3">
              {access.data?.canConfigureFacility && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditOpen(true)}
                    className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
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
                    className="flex items-center gap-2 rounded-md border border-red-200 px-3 py-2 text-sm text-red-700 hover:bg-red-50"
                  >
                    <Trash2 size={16} />
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAssignOpen(true)}
                    className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
                  >
                    Assign guest
                  </button>
                </>
              )}
            </div>
          </header>

          <section aria-label="Room information" className="grid gap-4 rounded-lg border bg-white p-4 sm:grid-cols-3">
            <div>
              <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Room ID</h2>
              <p className="mt-1 text-gray-900">{room.data.id}</p>
            </div>
            <div>
              <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Gender</h2>
              <p className="mt-1 text-gray-900">{room.data.gender ?? "Unspecified"}</p>
            </div>
            <div>
              <h2 className="text-xs font-medium uppercase tracking-wide text-gray-500">Capacity</h2>
              <p className="mt-1 text-gray-900">
                {room.data.guests.length} / {room.data.capacity ?? "Not set"}
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-gray-900">Guests currently staying</h2>
            {room.data.guests.length === 0 ? (
              <p className="rounded-lg border border-gray-200 bg-white p-4 text-gray-600">
                No guests are currently assigned to this room. Room assignment is optional.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-gray-100 text-gray-700">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">Guest</th>
                      <th scope="col" className="px-4 py-3 font-medium">Gender</th>
                      <th scope="col" className="px-4 py-3 font-medium">Stay status</th>
                      {access.data?.canConfigureFacility && (
                        <th scope="col" className="px-4 py-3 font-medium">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {room.data.guests.map((guest) => (
                      <tr key={guest.reservationId} className="border-t border-gray-200">
                        <td className="px-4 py-3 font-medium">
                          <Link
                            to="/guests/$guestId"
                            params={{ guestId: String(guest.guestId) }}
                            search={{ from: "guest-list" }}
                            className="text-blue-700 hover:underline"
                          >
                            {guest.name}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{guest.gender ?? "Not specified"}</td>
                        <td className="px-4 py-3 text-gray-700">{guest.status.replaceAll("_", " ")}</td>
                        {access.data?.canConfigureFacility && (
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={unassign.isPending}
                              onClick={() => unassign.mutate(guest)}
                              className="text-sm text-red-700 hover:underline disabled:opacity-50"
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
            {unassign.isError && (
              <p role="alert" className="text-sm text-red-600">
                {getErrorMessage(unassign.error, "Could not remove the guest from this room.")}
              </p>
            )}
          </section>
        </>
      )}

      {isAssignOpen && validRoomId && <AssignGuestModal roomId={roomId} onClose={() => setIsAssignOpen(false)} />}
      {isEditOpen && room.data && (
        <RoomFormModal room={room.data} onClose={() => setIsEditOpen(false)} />
      )}
      {isDeleteOpen && room.data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-room-title"
            className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
          >
            <h2 id="delete-room-title" className="text-xl font-semibold">Delete {room.data.name}?</h2>
            <p className="mt-3 text-sm text-gray-600">
              This permanently deletes the room. Rooms with linked beds or guest stays cannot be deleted.
            </p>
            {removeRoom.isError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {getErrorMessage(removeRoom.error, "Could not delete the room.")}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={removeRoom.isPending}
                onClick={() => setIsDeleteOpen(false)}
                className="rounded-md border px-4 py-2 text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removeRoom.isPending}
                onClick={() => removeRoom.mutate()}
                className="rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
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
