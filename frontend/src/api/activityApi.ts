import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
  ?? (import.meta.env.DEV ? "1" : undefined);

function getActivitiesPath() {
  if (!facilityId) throw new Error("VITE_FACILITY_ID must be configured for activity access.");
  return `/facilities/${encodeURIComponent(facilityId)}/activities`;
}

/** Services and events staff record attendance for. */
export const activityTypes = ["Shower", "Laundry", "Movie", "Art", "Dinner", "Breakfast"];

export interface ActivityRecord {
  id: number;
  guestId: number;
  guestName: string;
  preferredName: string | null;
  lastName: string | null;
  facilityId: number;
  activityType: string;
  /** Local date-time without an offset, e.g. 2026-10-27T18:30:00. */
  recordedAt: string;
}

export function recordActivity(guestId: number, activityType: string, attendanceDate?: string): Promise<ActivityRecord> {
  return api.post<ActivityRecord>(getActivitiesPath(), { guestId, activityType, attendanceDate }).then((response) => response.data);
}

export function removeActivity(activityId: number): Promise<void> {
  return api.delete(`${getActivitiesPath()}/${activityId}`);
}

/** Everything recorded at this facility on one day (YYYY-MM-DD), most recent first. */
export function getActivitiesOn(date: string): Promise<ActivityRecord[]> {
  return api.get<ActivityRecord[]>(getActivitiesPath(), { params: { date } }).then((response) => response.data);
}

/** A guest's attendance history at this facility, most recent first. */
export function getGuestActivities(guestId: number): Promise<ActivityRecord[]> {
  return api.get<ActivityRecord[]>(getActivitiesPath(), { params: { guestId } }).then((response) => response.data);
}
