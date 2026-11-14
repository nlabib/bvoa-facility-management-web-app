import { rpc } from "../services/rpc";

export interface AdminAccess {
  canConfigureFacility: boolean;
  canManageStaff: boolean;
  canManagePrograms: boolean;
  canManageProgramParticipation: boolean;
  canManageStorageBins: boolean;
}

export function getAdminAccess(): Promise<AdminAccess> {
  return rpc<AdminAccess>("get_admin_access");
}
