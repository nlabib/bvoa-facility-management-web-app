import { api } from "./api";

export interface AuthenticatedStaffMember {
  email: string;
}

export async function signIn(email: string, password: string): Promise<void> {
  const form = new URLSearchParams({ username: email, password });
  await api.post("/auth/login", form, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

export async function getCurrentStaffMember(): Promise<AuthenticatedStaffMember> {
  const response = await api.get<AuthenticatedStaffMember>("/auth/me");
  return response.data;
}

export async function signOut(): Promise<void> {
  await api.post("/auth/logout");
}
