import { api } from "../services/api";

export interface Guest {
    id: number;
    name: string;
}

interface GuestPage {
    content: Guest[];
}

export function searchGuests(name: string): Promise<Guest[]> {
    return api.get<GuestPage>(`/guests/search`, { params: { name } }).then((response) => response.data.content);
}

export function getGuests(): Promise<Guest[]> {
    return api.get<GuestPage>(`/guests`).then((response) => response.data.content);
}   

export function getGuest(id: number): Promise<Guest> {
    return api.get<Guest>(`/guests/${id}`).then((response) => response.data);
}

export function createGuest(name: string): Promise<Guest> {
    return api.post<Guest>(`/guests`, { name }).then((response) => response.data);
}

export function updateGuest(guest: Guest): Promise<Guest> {
    return api.put<Guest>(`/guests/${guest.id}`, guest).then((response) => response.data);
}

export function deleteGuest(id: number): Promise<void> {
    return api.delete<void>(`/guests/${id}`).then(() => undefined);
}
