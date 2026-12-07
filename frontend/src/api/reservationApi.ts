import { rpc } from "../services/rpc";

export interface Reservation {
  reservationId: number;
  serviceDate: string;
  requestedName: string;
  programCode: string;
  activeProgramIds: number[];
  activeProgramNames: string[];
  lateArrivalReason: string | null;
  notes: string | null;
  status: string;
  listedGuestId: number | null;
  checkedInGuestId: number | null;
  checkedInGuestGender: string | null;
  guestProfileDeleted: boolean;
  assignedBinId: number | null;
  assignedBinLabel: number | null;
  lastAssignedBinLabel: number | null;
  lastBinWasUnassigned: boolean;
  binSelectionMade: boolean;
  confirmationCount: number;
  preferredName: string | null;
  lastName: string | null;
  assignedRoomId: number | null;
  assignedRoomName: string | null;
}

export interface StorageBinOption {
  id: number;
  label: number;
  available: boolean;
  linensFresh: boolean | null;
  lastUsedDate: string | null;
  programId: number | null;
  programName: string | null;
  programCode: string | null;
  checkInDeadline: string | null;
}

export interface ReservationInput {
  requestedName: string;
  guestProfileId?: number;
  programCode?: string;
  lateArrivalReason?: string;
  notes?: string;
}

export function getReservations(serviceDate: string): Promise<Reservation[]> {
  return rpc<Reservation[]>("list_reservations", { p_service_date: serviceDate });
}

export function createReservation(
  serviceDate: string,
  input: ReservationInput,
): Promise<Reservation> {
  return rpc<Reservation>("create_reservation", {
    p_service_date: serviceDate,
    p_requested_name: input.requestedName,
    p_guest_profile_id: input.guestProfileId ?? null,
    p_program_code: input.programCode ?? null,
    p_late_arrival_reason: input.lateArrivalReason ?? null,
    p_notes: input.notes ?? null,
  });
}

export function updateReservation(id: number, input: ReservationInput): Promise<Reservation> {
  return rpc<Reservation>("update_reservation", {
    p_reservation_id: id,
    p_requested_name: input.requestedName,
    p_program_code: input.programCode ?? null,
    p_late_arrival_reason: input.lateArrivalReason ?? null,
    p_notes: input.notes ?? null,
  });
}

export function updateReservationStatus(id: number, status: string): Promise<void> {
  return rpc<void>("update_reservation_status", { p_reservation_id: id, p_status: status }).then(
    () => undefined,
  );
}

export function removeFromGuestList(id: number): Promise<void> {
  return rpc<void>("remove_reservation", { p_reservation_id: id }).then(() => undefined);
}

export function getStorageBins(): Promise<StorageBinOption[]> {
  return rpc<StorageBinOption[]>("list_bin_options", {});
}

export function updateReservationBin(id: number, storageBinId: number | null): Promise<void> {
  return rpc<void>("update_reservation_bin", {
    p_reservation_id: id,
    p_storage_bin_id: storageBinId,
  }).then(() => undefined);
}
