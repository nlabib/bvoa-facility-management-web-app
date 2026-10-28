import { api } from "../services/api";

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

export function updateOwnAccount(input: {
  currentPassword: string;
  email: string;
  newPassword?: string;
}): Promise<{ email: string; reauthenticate: string }> {
  return api.put<{ email: string; reauthenticate: string }>("/staff/me", input)
    .then((response) => response.data);
}
