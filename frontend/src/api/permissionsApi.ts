import { rpc } from "../services/rpc";

/** Permission codes the database functions check (see the default-roles migration). */
export type PermissionCode =
  | "GUEST_READ"
  | "GUEST_CREATE"
  | "GUEST_UPDATE"
  | "ACTIVITY_CREATE"
  | "RESERVATION_CREATE"
  | "RESERVATION_READ"
  | "RESERVATION_UPDATE"
  | "BIN_ASSIGN"
  | "CHECK_IN_CONFIRM"
  | "FACILITY_CONFIGURE"
  | "STORAGE_BIN_MANAGE"
  | "STAFF_ROLE_MANAGE"
  | "REPORT_VIEW"
  | "PROGRAM_MANAGE"
  | "PROGRAM_PARTICIPATION_MANAGE"
  | "SURVEY_ADMINISTER"
  | "SURVEY_READ";

/** What the signed-in staff member may do at the selected facility. */
export function getMyPermissions(): Promise<string[]> {
  return rpc<string[]>("list_my_permissions");
}
