import { rpc } from "../services/rpc";

export interface AdminAccess {
  canConfigureFacility: boolean;
  canManageStaff: boolean;
}

export function getAdminAccess(): Promise<AdminAccess> {
  return rpc<AdminAccess>("get_admin_access");
}
