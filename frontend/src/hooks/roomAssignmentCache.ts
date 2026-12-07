import type { QueryClient } from "@tanstack/react-query";
import type { Reservation } from "../api/reservationApi";
import type { RoomAssignmentCandidate, RoomDetails, RoomGuest, RoomListItem } from "../api/roomApi";
import type { Guest } from "../features/guests/guestApi";

export interface RoomAssignmentCacheUpdate {
  reservationId: number;
  guestId: number;
  guestName: string;
  gender: string | null;
  status: string;
  serviceDate: string;
  previousRoomId: number | null;
  roomId: number | null;
  /** Available when an assignment originates from a room-details page. */
  roomName?: string | null;
}

export function updateRoomAssignmentCache(
  queryClient: QueryClient,
  update: RoomAssignmentCacheUpdate,
) {
  const rooms = queryClient.getQueryData<RoomListItem[]>(["rooms"]) ?? [];
  const nextRoomName =
    update.roomId === null
      ? null
      : (update.roomName ?? rooms.find((room) => room.id === update.roomId)?.name ?? null);

  queryClient.setQueriesData<Reservation[]>({ queryKey: ["reservations"] }, (reservations) =>
    reservations?.map((reservation) =>
      reservation.reservationId === update.reservationId
        ? {
            ...reservation,
            assignedRoomId: update.roomId,
            assignedRoomName: nextRoomName,
          }
        : reservation,
    ),
  );

  if (update.previousRoomId !== update.roomId) {
    queryClient.setQueryData<RoomListItem[]>(["rooms"], (currentRooms) =>
      currentRooms?.map((room) => ({
        ...room,
        occupancyCount: Math.max(
          0,
          room.occupancyCount +
            (room.id === update.roomId ? 1 : 0) -
            (room.id === update.previousRoomId ? 1 : 0),
        ),
      })),
    );
  }

  queryClient.setQueryData<Guest>(["guests", update.guestId], (guest) =>
    guest ? { ...guest, assignedRoom: nextRoomName } : guest,
  );

  queryClient.setQueriesData<RoomDetails>({ queryKey: ["room"] }, (room) => {
    if (!room || (room.id !== update.previousRoomId && room.id !== update.roomId)) return room;
    const guests = room.guests.filter((guest) => guest.reservationId !== update.reservationId);
    if (room.id === update.roomId) {
      const assignedGuest: RoomGuest = {
        reservationId: update.reservationId,
        guestId: update.guestId,
        name: update.guestName,
        gender: update.gender,
        status: update.status,
        serviceDate: update.serviceDate,
      };
      guests.push(assignedGuest);
    }
    return { ...room, guests };
  });

  queryClient.setQueriesData<RoomAssignmentCandidate[]>(
    { queryKey: ["room-assignment-candidates"] },
    (candidates) =>
      candidates?.map((candidate) =>
        candidate.reservationId === update.reservationId
          ? { ...candidate, currentRoomId: update.roomId, currentRoomName: nextRoomName }
          : candidate,
      ),
  );
}
