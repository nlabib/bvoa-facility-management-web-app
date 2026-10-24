import { api } from "./api";

export interface AuthenticatedStaffMember {
  email: string;
}

/** Gets a CSRF cookie before a login or another mutating API request. */
export async function initializeCsrf(): Promise<void> {
  await api.get("/auth/csrf");
}

export async function signIn(email: string, password: string): Promise<void> {
  await initializeCsrf();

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
