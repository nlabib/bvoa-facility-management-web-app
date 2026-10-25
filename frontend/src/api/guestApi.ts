import { api } from "../services/api";

export interface Guest {
    id: number;
    name: string;
}

export function searchGuests(name: string): Promise<Guest[]> {
    return api.get<Guest[]>(`/guests/search`, { params: { name } }).then((response) => response.data);
}

export function getGuests(): Promise<Guest[]> {
    return api.get<Guest[]>(`/guests`).then((response) => response.data);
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

