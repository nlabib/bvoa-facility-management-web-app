import { api, clearCsrfToken } from "./api";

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
  try {
    await api.post("/auth/logout");
  } finally {
    // Spring Security removes the previous session's CSRF token during logout.
    // This must run even if the logout response is interrupted because the UI
    // still returns to the sign-in screen.
    clearCsrfToken();
  }
}
