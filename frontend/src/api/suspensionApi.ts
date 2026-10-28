import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
  ?? (import.meta.env.DEV ? "1" : undefined);

function getFacilityPath() {
  if (!facilityId) throw new Error("VITE_FACILITY_ID must be configured for suspension access.");
  return `/facilities/${encodeURIComponent(facilityId)}`;
}

export interface Suspension {
  id: number;
  guestId: number;
  reason: string;
  notes: string | null;
  /** YYYY-MM-DD */
  startsOn: string;
  /** Earliest date (YYYY-MM-DD) the guest may call in or stay again. */
  returnsOn: string;
  createdBy: string;
  createdAt: string;
  liftedAt: string | null;
  liftedBy: string | null;
  active: boolean;
}

export interface ActiveSuspension {
  guestId: number;
  reason: string;
  returnsOn: string;
}

/** A standard suspension configured on the Admin page. */
export interface SuspensionRuleOption {
  reason: string;
  durationDays: number;
}

export interface CreateSuspensionInput {
  reason: string;
  durationDays: number;
  /** Defaults to today (Eastern) when omitted. */
  startsOn?: string | null;
  notes?: string | null;
}

export function getGuestSuspensions(guestId: number): Promise<Suspension[]> {
  return api.get<Suspension[]>(`${getFacilityPath()}/guests/${guestId}/suspensions`).then((response) => response.data);
}

export function createSuspension(guestId: number, input: CreateSuspensionInput): Promise<Suspension> {
  return api.post<Suspension>(`${getFacilityPath()}/guests/${guestId}/suspensions`, input).then((response) => response.data);
}

export function liftSuspension(suspensionId: number): Promise<Suspension> {
  return api.post<Suspension>(`${getFacilityPath()}/suspensions/${suspensionId}/lift`).then((response) => response.data);
}

/** Active suspensions for the given guests; guests without one are omitted. */
export function getActiveSuspensions(guestIds: number[]): Promise<ActiveSuspension[]> {
  if (guestIds.length === 0) return Promise.resolve([]);
  return api.get<ActiveSuspension[]>(`${getFacilityPath()}/suspensions/active`, { params: { guestIds: guestIds.join(",") } })
    .then((response) => response.data);
}

export function getSuspensionRuleOptions(): Promise<SuspensionRuleOption[]> {
  return api.get<SuspensionRuleOption[]>(`${getFacilityPath()}/suspension-rules`).then((response) => response.data);
}

/** "Dec 25, 2026" from a YYYY-MM-DD date, without time-zone shifts. */
export function formatSuspensionDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}
