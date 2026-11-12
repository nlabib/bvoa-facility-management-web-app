export type AuthMode = "signIn" | "signUp";

export const MIN_PASSWORD_LENGTH = 8;

/** Turns a Supabase Auth error into a short message a staff member can act on. */
export function authErrorMessage(mode: AuthMode, error: unknown): string {
  const message = error instanceof Error ? error.message : "";

  if (/failed to fetch|network/i.test(message)) {
    return "Can't reach the server. Check your internet connection and try again.";
  }

  if (mode === "signIn") {
    if (message.includes("Invalid login credentials")) {
      return "Email or password is incorrect.";
    }
    if (message.includes("Email not confirmed")) {
      return "Please confirm your email address first, using the link we sent you.";
    }
    return "Unable to sign in. Please try again.";
  }

  if (/already registered|already exists/i.test(message)) {
    return "An account with this email already exists. Sign in instead.";
  }
  return message || "Unable to create the account. Please try again.";
}
