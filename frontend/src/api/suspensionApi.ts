import type { Guest } from "../features/guests/guestApi";
import { rpc } from "../services/rpc";

export interface Suspension {
  id: number;
  guestId: number;
  reason: string;
  notes: string | null;
  /** YYYY-MM-DD */
  startsOn: string;
  /** Earliest date (YYYY-MM-DD) the guest may call in or stay again. */
  returnsOn: string | null;
  createdBy: string;
  createdAt: string;
  liftedAt: string | null;
  liftedBy: string | null;
  active: boolean;
}

export interface ActiveSuspension {
  guestId: number;
  reason: string;
  returnsOn: string | null;
}

/** A guest who is suspended today, for the Dashboard's quick view. */
export interface SuspendedGuest {
  guest: Guest;
  reason: string;
  /** YYYY-MM-DD */
  startsOn: string;
  /** Earliest date (YYYY-MM-DD) the guest may return; null when indefinite. */
  returnsOn: string | null;
}

/** A standard suspension configured on the Admin page. */
export interface SuspensionRuleOption {
  reason: string;
  durationDays: number;
  durationYears?: number;
  durationMonths?: number;
  durationDaysExtra?: number;
  indefinite?: boolean;
}

export interface CreateSuspensionInput {
  reason: string;
  durationYears: number;
  durationMonths: number;
  durationDays: number;
  indefinite: boolean;
  /** Defaults to today (Eastern) when omitted. */
  startsOn?: string | null;
  notes?: string | null;
}

export function getGuestSuspensions(guestId: number): Promise<Suspension[]> {
  return rpc<Suspension[]>("list_guest_suspensions", { p_guest_id: guestId });
}

export function createSuspension(
  guestId: number,
  input: CreateSuspensionInput,
): Promise<Suspension> {
  return rpc<Suspension>("create_suspension", {
    p_guest_id: guestId,
    p_reason: input.reason,
    p_duration_days: input.durationDays,
    p_starts_on: input.startsOn ?? null,
    p_notes: input.notes ?? null,
    p_duration_years: input.durationYears,
    p_duration_months: input.durationMonths,
    p_indefinite: input.indefinite,
  });
}

export function liftSuspension(suspensionId: number): Promise<Suspension> {
  return rpc<Suspension>("lift_suspension", { p_suspension_id: suspensionId });
}

/** Active suspensions for the given guests; guests without one are omitted. */
export function getActiveSuspensions(guestIds: number[]): Promise<ActiveSuspension[]> {
  if (guestIds.length === 0) return Promise.resolve([]);
  return rpc<ActiveSuspension[]>("list_active_suspensions", { p_guest_ids: guestIds });
}

/** Everyone suspended today at this facility, soonest return first, indefinite last. */
export function getSuspendedGuests(): Promise<SuspendedGuest[]> {
  return rpc<SuspendedGuest[]>("list_suspended_guests");
}

export function getSuspensionRuleOptions(): Promise<SuspensionRuleOption[]> {
  return rpc<SuspensionRuleOption[]>("list_suspension_rule_options");
}

/** "Dec 25, 2026" from a YYYY-MM-DD date, without time-zone shifts. */
export function formatSuspensionDate(value: string | null): string {
  if (value === null) return "Indefinite";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
