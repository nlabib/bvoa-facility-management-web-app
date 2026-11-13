import { getSiteUrl } from "../lib/siteUrl";
import { callFunction } from "./rpc";
import { supabase } from "./supabase";

export interface AuthenticatedStaffMember {
  email: string;
  /** False until an administrator gives the account a role at a facility. */
  approved: boolean;
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/**
 * Creates a Supabase Auth account. When email confirmation is on, the person
 * must follow the emailed link before they can sign in. Either way the staff
 * account has no access until an administrator approves it.
 * Returns true when the person is signed in straight away.
 */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${getSiteUrl()}/login` },
  });
  if (error) throw error;
  return data.session !== null;
}

/**
 * Emails a password-reset link. The link signs the person in and opens
 * /reset-password, where they choose a new password. Supabase does not say
 * whether the email has an account, so neither does the app.
 */
export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getSiteUrl()}/reset-password`,
  });
  if (error) throw error;
}

export async function changePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function getCurrentStaffMember(): Promise<AuthenticatedStaffMember> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Not signed in");
  // Also creates the staff account on first sign-in (with no access until approved).
  return callFunction<AuthenticatedStaffMember>("current_staff_member");
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}
