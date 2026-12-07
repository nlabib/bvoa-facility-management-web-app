import { facilityId, rpc } from "../services/rpc";

export interface PermissionView {
  code: string;
  description: string | null;
}

export interface RoleView {
  code: string;
  displayName: string;
  description: string | null;
  permissions: string[];
}

export interface StaffMemberView {
  email: string;
  roles: string[];
  canManage: boolean;
  /** Explicit facility-only exceptions; omitted permissions inherit from roles. */
  permissionOverrides: Record<string, boolean>;
}

export interface StaffManagementData {
  staff: StaffMemberView[];
  roles: RoleView[];
  permissions: PermissionView[];
  delegablePermissions: string[];
  canAssignAdmin: boolean;
}

export function getStaffManagement(): Promise<StaffManagementData> {
  return rpc<StaffManagementData>("get_staff_management", { p_facility_id: facilityId });
}

/**
 * Gives an email roles at this facility. If the person already signed up this
 * approves them; otherwise the roles are waiting when they sign up.
 */
export function createStaffMember(input: {
  email: string;
  roleCodes: string[];
}): Promise<StaffMemberView> {
  return rpc<StaffMemberView>("create_staff_member", {
    p_facility_id: facilityId,
    p_email: input.email,
    p_role_codes: input.roleCodes,
  });
}

export function createRole(input: {
  code: string;
  displayName: string;
  description: string;
  permissionCodes: string[];
}): Promise<RoleView> {
  return rpc<RoleView>("create_role", {
    p_facility_id: facilityId,
    p_code: input.code,
    p_display_name: input.displayName,
    p_description: input.description ?? null,
    p_permission_codes: input.permissionCodes,
  });
}

export function updateRolePermissions(input: {
  roleCode: string;
  permissionCodes: string[];
}): Promise<RoleView> {
  return rpc<RoleView>("update_role_permissions", {
    p_facility_id: facilityId,
    p_role_code: input.roleCode,
    p_permission_codes: input.permissionCodes,
  });
}

export function updateRoleDetails(input: {
  roleCode: string;
  displayName: string;
  description: string;
}): Promise<RoleView> {
  return rpc<RoleView>("update_role_details", {
    p_facility_id: facilityId,
    p_role_code: input.roleCode,
    p_display_name: input.displayName,
    p_description: input.description ?? null,
  });
}

export function deleteRole(roleCode: string): Promise<void> {
  return rpc<void>("delete_role", {
    p_facility_id: facilityId,
    p_role_code: roleCode,
  }).then(() => undefined);
}

export function updateFacilityStaffAccess(input: {
  email: string;
  roleCodes: string[];
  permissionOverrides: Record<string, boolean>;
}): Promise<StaffMemberView> {
  return rpc<StaffMemberView>("update_facility_staff_access", {
    p_facility_id: facilityId,
    p_email: input.email,
    p_role_codes: input.roleCodes,
    p_permission_overrides: input.permissionOverrides,
  });
}

export function removeStaffFromFacility(email: string): Promise<void> {
  return rpc<void>("remove_staff_from_facility", {
    p_facility_id: facilityId,
    p_email: email,
  }).then(() => undefined);
}
