import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
    ?? (import.meta.env.DEV ? "1" : undefined);

function getGuestsPath() {
    if (!facilityId) {
        throw new Error("VITE_FACILITY_ID must be configured for facility-scoped guest access.");
    }
    return `/facilities/${encodeURIComponent(facilityId)}/guests`;
}

export interface Guest {
    id: number;
    name: string;
    firstName?: string | null;
    preferredName?: string | null;
    middleNames?: string | null;
    lastName?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
    disabilityAffectsMovement: boolean;
    mobilityDisabilityDetails?: string | null;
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
    preferredName?: string | null;
    middleNames?: string | null;
    lastName: string;
}

export type UpdateGuestInput = Omit<Guest, "id" | "name">;

/** Spring Data's JSON representation for a paginated endpoint. */
interface PageResponse<T> {
    content: T[];
}

export function searchGuests(name: string): Promise<Guest[]> {
    return api
        .get<PageResponse<Guest>>(`${getGuestsPath()}/search`, { params: { name } })
        .then((response) => response.data.content);
}

export function getGuests(): Promise<Guest[]> {
    return api
        .get<PageResponse<Guest>>(getGuestsPath())
        .then((response) => response.data.content);
}   

export function getGuest(id: number): Promise<Guest> {
    return api.get<Guest>(`${getGuestsPath()}/${id}`).then((response) => response.data);
}

export function createGuest(guest: CreateGuestInput): Promise<Guest> {
    return api.post<Guest>(getGuestsPath(), guest).then((response) => response.data);
}

export function updateGuest(id: number, guest: UpdateGuestInput): Promise<Guest> {
    return api.put<Guest>(`${getGuestsPath()}/${id}`, guest).then((response) => response.data);
}

export function deleteGuest(id: number): Promise<void> {
    return api.delete<void>(`${getGuestsPath()}/${id}`).then(() => undefined);
}

export function getPotentialDuplicates(id: number): Promise<Guest[]> {
    return api.get<Guest[]>(`${getGuestsPath()}/${id}/potential-duplicates`).then((response) => response.data);
}

export function getEmergencyContacts(id: number): Promise<EmergencyContact[]> {
    return api.get<EmergencyContact[]>(`${getGuestsPath()}/${id}/emergency-contacts`).then((response) => response.data);
}

export function mergeGuest(sourceGuestId: number, targetGuestId: number): Promise<Guest> {
    return api.post<Guest>(`${getGuestsPath()}/${sourceGuestId}/merge-into/${targetGuestId}`).then((response) => response.data);
}
