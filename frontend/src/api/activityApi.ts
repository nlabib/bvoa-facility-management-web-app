import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID;
if (!facilityId) throw new Error("VITE_FACILITY_ID must be configured for activity access.");

export function recordActivity(guestId: number, activityType: string): Promise<void> {
  return api.post(`/facilities/${encodeURIComponent(facilityId)}/activities`, { guestId, activityType });
}
