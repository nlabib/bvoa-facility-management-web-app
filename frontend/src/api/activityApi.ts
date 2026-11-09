import { rpc } from "../services/rpc";

/** Services and events staff record attendance for. */
export const activityTypes = ["Shower", "Laundry", "Movie", "Art", "Dinner", "Breakfast"];

/** Uses the staff-facing label while comparisons remain case-insensitive. */
export function displayActivityType(activityType: string): string {
  return activityTypes.find((type) => type.localeCompare(activityType, undefined, { sensitivity: "accent" }) === 0)
    ?? activityType;
}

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
  return rpc<ActivityRecord>("record_activity", { p_guest_id: guestId, p_activity_type: activityType, p_attendance_date: attendanceDate ?? null });
}

export function removeActivity(activityId: number): Promise<void> {
  return rpc<void>("remove_activity", { p_activity_id: activityId }).then(() => undefined);
}

/** Everything recorded at this facility on one day (YYYY-MM-DD), most recent first. */
export function getActivitiesOn(date: string): Promise<ActivityRecord[]> {
  return rpc<ActivityRecord[]>("list_activities_on", { p_date: date });
}

/** A guest's attendance history at this facility, most recent first. */
export function getGuestActivities(guestId: number): Promise<ActivityRecord[]> {
  return rpc<ActivityRecord[]>("list_guest_activities", { p_guest_id: guestId });
}
