import { api, getCsrfToken } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
  ?? (import.meta.env.DEV ? "1" : undefined);

function getFacilityStaffPath() {
  if (!facilityId) {
    throw new Error("VITE_FACILITY_ID must be configured for facility staff management.");
  }
  return `/facilities/${encodeURIComponent(facilityId)}/staff-management`;
}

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
}

export interface StaffManagementData {
  staff: StaffMemberView[];
  roles: RoleView[];
  permissions: PermissionView[];
}

export function getStaffManagement(): Promise<StaffManagementData> {
  return api.get<StaffManagementData>(getFacilityStaffPath())
    .then((response) => response.data);
}

export function createStaffMember(input: {
  email: string;
  password: string;
  roleCodes: string[];
}): Promise<StaffMemberView> {
  return api.post<StaffMemberView>(`${getFacilityStaffPath()}/staff`, input)
    .then((response) => response.data);
}

export function createRole(input: {
  code: string;
  displayName: string;
  description: string;
  permissionCodes: string[];
}): Promise<RoleView> {
  return api.post<RoleView>(`${getFacilityStaffPath()}/roles`, input)
    .then((response) => response.data);
}

export function updateRolePermissions(input: {
  roleCode: string;
  permissionCodes: string[];
}): Promise<RoleView> {
  return api.put<RoleView>(
    `${getFacilityStaffPath()}/roles/${encodeURIComponent(input.roleCode)}/permissions`,
    { permissionCodes: input.permissionCodes },
  ).then((response) => response.data);
}

export function updateRoleDetails(input: {
  roleCode: string;
  displayName: string;
  description: string;
}): Promise<RoleView> {
  return api.put<RoleView>(
    `${getFacilityStaffPath()}/roles/${encodeURIComponent(input.roleCode)}`,
    { displayName: input.displayName, description: input.description },
  ).then((response) => response.data);
}

export function deleteRole(roleCode: string): Promise<void> {
  return api.delete(`${getFacilityStaffPath()}/roles/${encodeURIComponent(roleCode)}`);
}

export function updateFacilityStaffRoles(input: {
  email: string;
  roleCodes: string[];
}): Promise<StaffMemberView> {
  return api.put<StaffMemberView>(
    `${getFacilityStaffPath()}/staff/${encodeURIComponent(input.email)}/roles`,
    { roleCodes: input.roleCodes },
  ).then((response) => response.data);
}

export function removeStaffFromFacility(email: string): Promise<void> {
  return api.delete(`${getFacilityStaffPath()}/staff/${encodeURIComponent(email)}`);
}

export function updateOwnAccount(input: {
  currentPassword: string;
  email: string;
  newPassword?: string;
}): Promise<{ email: string; reauthenticate: string }> {
  return getCsrfToken().then((csrfToken) =>
    api.put<{ email: string; reauthenticate: string }>("/staff/me", input, {
      headers: { "X-XSRF-TOKEN": csrfToken },
    }),
  )
    .then((response) => response.data);
}
