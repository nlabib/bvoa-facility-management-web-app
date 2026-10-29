import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
  ?? (import.meta.env.DEV ? "1" : undefined);

function getReservationsPath() {
  if (!facilityId) {
    throw new Error("VITE_FACILITY_ID must be configured for facility-scoped reservation access.");
  }
  return `/facilities/${encodeURIComponent(facilityId)}/reservations`;
}

export interface Reservation {
  reservationId: number;
  serviceDate: string;
  requestedName: string;
  programCode: string;
  lateArrivalReason: string | null;
  notes: string | null;
  status: string;
  listedGuestId: number | null;
  checkedInGuestId: number | null;
  guestProfileDeleted: boolean;
  assignedBinId: number | null;
  assignedBinLabel: number | null;
  lastAssignedBinLabel: number | null;
  binSelectionMade: boolean;
  confirmationCount: number;
  preferredName: string | null;
  lastName: string | null;
}

export interface StorageBinOption {
  id: number;
  label: number;
  available: boolean;
}

export interface ReservationInput {
  requestedName: string;
  guestProfileId?: number;
  programCode?: string;
  lateArrivalReason?: string;
  notes?: string;
}

export function getReservations(serviceDate: string): Promise<Reservation[]> {
  return api.get<Reservation[]>(getReservationsPath(), { params: { serviceDate } })
    .then((response) => response.data);
}

export function createReservation(serviceDate: string, input: ReservationInput): Promise<Reservation> {
  return api.post(`${getReservationsPath().replace(/\/reservations$/, "/reservation-requests")}`, {
    serviceDate,
    ...input,
  }).then((response) => response.data);
}

export function updateReservation(id: number, input: ReservationInput): Promise<Reservation> {
  return api.patch<Reservation>(`${getReservationsPath()}/${id}`, input).then((response) => response.data);
}

export function updateReservationStatus(id: number, status: string): Promise<void> {
  return api.patch(`${getReservationsPath()}/${id}/status`, { status });
}

export function removeFromGuestList(id: number): Promise<void> {
  return api.delete(`${getReservationsPath()}/${id}`);
}

export function getStorageBins(): Promise<StorageBinOption[]> {
  return api.get<StorageBinOption[]>(`${getReservationsPath().replace(/\/reservations$/, "/bins")}`)
    .then((response) => response.data);
}

export function updateReservationBin(id: number, storageBinId: number | null): Promise<void> {
  return api.put(`${getReservationsPath()}/${id}/bin`, { storageBinId });
}
