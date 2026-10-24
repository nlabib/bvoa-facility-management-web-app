import { api } from "./client";

export interface Guest {
    id: number;
    name: string;
}

export function searchGuests(name: string): Promise<Guest[]> {
    return api<Guest[]>(`/api/guests/search?name=${encodeURIComponent(name)}`);
}

export function getGuests(): Promise<Guest[]> {
    return api<Guest[]>(`/api/guests`);
}   

export function getGuest(id: number): Promise<Guest> {
    return api<Guest>(`/api/guests/${id}`);
}

export function createGuest(name: string): Promise<Guest> {
    return api<Guest>(`/api/guests`, {
        method: "POST",
        body: JSON.stringify({ name }),
    });
}

export function updateGuest(guest: Guest): Promise<Guest> {
    return api<Guest>(`/api/guests/${guest.id}`, {
        method: "PUT",
        body: JSON.stringify(guest),
    });
}

