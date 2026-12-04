import { rpc } from "../services/rpc";

export interface Room {
  id: number;
  name: string;
  gender: string | null;
  capacity: number | null;
}

export interface RoomListItem extends Room {
  occupancyCount: number;
}

export interface CreateRoomInput {
  name: string;
  gender: string | null;
  capacity: number | null;
}

export interface RoomGuest {
  reservationId: number;
  guestId: number;
  name: string;
  gender: string | null;
  status: string;
  serviceDate: string;
}

export interface RoomDetails extends Room {
  guests: RoomGuest[];
}

export type RoomAssignmentCandidate = Pick<
  RoomGuest,
  "reservationId" | "guestId" | "name" | "status" | "serviceDate"
> & {
  currentRoomId: number | null;
  currentRoomName: string | null;
};

export function getRooms(): Promise<RoomListItem[]> {
  return rpc<RoomListItem[]>("list_rooms").then((rooms) => rooms.sort((a, b) => a.id - b.id));
}

export function getRoomDetails(roomId: number): Promise<RoomDetails> {
  return rpc<RoomDetails>("get_room_details", { p_room_id: roomId });
}

export function getRoomAssignmentCandidates(roomId: number): Promise<RoomAssignmentCandidate[]> {
  return rpc<RoomAssignmentCandidate[]>("list_room_assignment_candidates", { p_room_id: roomId });
}

export function assignGuestToRoom(reservationId: number, roomId: number | null): Promise<void> {
  return rpc<void>("assign_room_to_reservation", {
    p_reservation_id: reservationId,
    p_room_id: roomId,
  });
}

export function createRoom(input: CreateRoomInput): Promise<Room> {
  return rpc<Room>("create_room", {
    p_name: input.name,
    p_gender: input.gender,
    p_capacity: input.capacity,
  });
}

export function updateRoom(roomId: number, input: CreateRoomInput): Promise<Room> {
  return rpc<Room>("update_room", {
    p_room_id: roomId,
    p_name: input.name,
    p_gender: input.gender,
    p_capacity: input.capacity,
  });
}

export function deleteRoom(roomId: number): Promise<void> {
  return rpc<void>("delete_room", { p_room_id: roomId });
}
