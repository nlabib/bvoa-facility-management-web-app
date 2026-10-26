import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID;

if (!facilityId) {
  throw new Error("VITE_FACILITY_ID must be configured for facility-scoped reservation access.");
}

const reservationsPath = `/facilities/${encodeURIComponent(facilityId)}/reservations`;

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
  confirmationCount: number;
}

export interface ReservationInput {
  requestedName: string;
  guestProfileId?: number;
  programCode?: string;
  lateArrivalReason?: string;
  notes?: string;
}

export function getReservations(serviceDate: string): Promise<Reservation[]> {
  return api.get<Reservation[]>(reservationsPath, { params: { serviceDate } })
    .then((response) => response.data);
}

export function createReservation(serviceDate: string, input: ReservationInput): Promise<Reservation> {
  return api.post(`${reservationsPath.replace(/\/reservations$/, "/reservation-requests")}`, {
    serviceDate,
    ...input,
  }).then((response) => response.data);
}

export function updateReservation(id: number, input: ReservationInput): Promise<Reservation> {
  return api.patch<Reservation>(`${reservationsPath}/${id}`, input).then((response) => response.data);
}

export function updateReservationStatus(id: number, status: string): Promise<void> {
  return api.patch(`${reservationsPath}/${id}/status`, { status });
}
