import type { ActivityRecord } from "../../api/activityApi";

export function formatActivityGuestName(entry: ActivityRecord) {
  if (!entry.preferredName) return entry.guestName;
  return entry.lastName ? `“${entry.preferredName}” ${entry.lastName}` : `“${entry.preferredName}”`;
}
