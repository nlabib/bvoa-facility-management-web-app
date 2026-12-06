export type AuthMode = "signIn" | "signUp";

export const MIN_PASSWORD_LENGTH = 8;

/** Turns a Supabase Auth error into a short message a staff member can act on. */
const NETWORK_ERROR = /failed to fetch|network/i;
const RATE_LIMIT = /rate limit|only request this after|too many/i;
/**
 * Supabase's built-in email service only delivers to the project's team
 * members ("Email address not authorized") and fails outright when custom SMTP
 * is missing or misconfigured ("Error sending recovery email"). Both need an
 * administrator to set up email sending (docs/DEPLOYMENT.md, Auth email delivery).
 */
const EMAIL_NOT_AUTHORIZED = /email address not authorized/i;
const EMAIL_SEND_FAILED = /error sending (recovery|confirmation|magic link|invite)? ?email/i;
const EMAIL_SETUP_MESSAGE =
  "We couldn't send the email. Email sending isn't set up for this address yet. Please contact your administrator.";

/** Message for errors while requesting a reset email or saving a new password. */
export function passwordResetErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (NETWORK_ERROR.test(message)) {
    return "Can't reach the server. Check your internet connection and try again.";
  }
  if (RATE_LIMIT.test(message)) {
    return "Too many attempts. Please wait a minute, then try again.";
  }
  if (EMAIL_NOT_AUTHORIZED.test(message) || EMAIL_SEND_FAILED.test(message)) {
    return EMAIL_SETUP_MESSAGE;
  }
  if (/different from the old password/i.test(message)) {
    return "Choose a password you haven't used for this account before.";
  }
  if (/session|jwt|expired/i.test(message)) {
    return "Your reset link has expired. Request a new one from the sign-in page.";
  }
  return message || "Something went wrong. Please try again.";
}

export function authErrorMessage(mode: AuthMode, error: unknown): string {
  const message = error instanceof Error ? error.message : "";

  if (NETWORK_ERROR.test(message)) {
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

  if (EMAIL_NOT_AUTHORIZED.test(message) || EMAIL_SEND_FAILED.test(message)) {
    return EMAIL_SETUP_MESSAGE;
  }
  if (RATE_LIMIT.test(message)) {
    return "Too many attempts. Please wait a minute, then try again.";
  }
  if (/already registered|already exists/i.test(message)) {
    return "An account with this email already exists. Sign in instead.";
  }
  return message || "Unable to create the account. Please try again.";
}
