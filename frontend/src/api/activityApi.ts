import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
  ?? (import.meta.env.DEV ? "1" : undefined);

function getActivitiesPath() {
  if (!facilityId) throw new Error("VITE_FACILITY_ID must be configured for activity access.");
  return `/facilities/${encodeURIComponent(facilityId)}/activities`;
}

export function recordActivity(guestId: number, activityType: string): Promise<void> {
  return api.post(getActivitiesPath(), { guestId, activityType });
}
