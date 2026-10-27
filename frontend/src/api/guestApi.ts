import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID;

if (!facilityId) {
    throw new Error("VITE_FACILITY_ID must be configured for facility-scoped guest access.");
}

const guestsPath = `/facilities/${encodeURIComponent(facilityId)}/guests`;

export interface Guest {
    id: number;
    name: string;
    firstName: string;
    lastName: string;
    dateOfBirth?: string | null;
    gender?: string | null;
    disabilityAffectsMovement: boolean;
    profilePhotoUrl?: string | null;
}

export interface EmergencyContact {
    id: number;
    name: string;
    relationship?: string | null;
    phoneNumber?: string | null;
    email?: string | null;
    primary: boolean;
}

export interface CreateGuestInput {
    firstName: string;
    lastName: string;
}

/** Spring Data's JSON representation for a paginated endpoint. */
interface PageResponse<T> {
    content: T[];
}

export function searchGuests(name: string): Promise<Guest[]> {
    return api
        .get<PageResponse<Guest>>(`${guestsPath}/search`, { params: { name } })
        .then((response) => response.data.content);
}

export function getGuests(): Promise<Guest[]> {
    return api
        .get<PageResponse<Guest>>(guestsPath)
        .then((response) => response.data.content);
}   

export function getGuest(id: number): Promise<Guest> {
    return api.get<Guest>(`${guestsPath}/${id}`).then((response) => response.data);
}

export function createGuest(guest: CreateGuestInput): Promise<Guest> {
    return api.post<Guest>(`/guests`, guest).then((response) => response.data);
}

export function updateGuest(guest: Guest): Promise<Guest> {
    return api.put<Guest>(`${guestsPath}/${guest.id}`, guest).then((response) => response.data);
}

export function deleteGuest(id: number): Promise<void> {
    return api.delete<void>(`/guests/${id}`).then(() => undefined);
}

export function getPotentialDuplicates(id: number): Promise<Guest[]> {
    return api.get<Guest[]>(`/guests/${id}/potential-duplicates`).then((response) => response.data);
}

export function getEmergencyContacts(id: number): Promise<EmergencyContact[]> {
    return api.get<EmergencyContact[]>(`/guests/${id}/emergency-contacts`).then((response) => response.data);
}

export function mergeGuest(sourceGuestId: number, targetGuestId: number): Promise<Guest> {
    return api.post<Guest>(`/guests/${sourceGuestId}/merge-into/${targetGuestId}`).then((response) => response.data);
}
