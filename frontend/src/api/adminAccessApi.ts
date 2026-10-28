import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
  ?? (import.meta.env.DEV ? "1" : undefined);

function getAdminAccessPath() {
  if (!facilityId) {
    throw new Error("VITE_FACILITY_ID must be configured for facility administration.");
  }
  return `/facilities/${encodeURIComponent(facilityId)}/admin-access`;
}

export interface AdminAccess {
  canConfigureFacility: boolean;
  canManageStaff: boolean;
}

export function getAdminAccess(): Promise<AdminAccess> {
  return api.get<AdminAccess>(getAdminAccessPath()).then((response) => response.data);
}
