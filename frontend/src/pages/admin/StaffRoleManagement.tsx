import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { X } from "lucide-react";
import {
  createRole,
  createStaffMember,
  deleteRole,
  getStaffManagement,
  removeStaffFromFacility,
  updateFacilityStaffAccess,
  updateRoleDetails,
  updateRolePermissions,
  type RoleView,
  type StaffMemberView,
} from "../../api/staffManagementApi";
import { changePassword, getCurrentStaffMember } from "../../services/auth";

function errorText(error: unknown, fallback: string) {
  if (axios.isAxiosError(error) && typeof error.response?.data?.message === "string") {
    return error.response.data.message;
  }
  return fallback;
}

export default function StaffRoleManagement() {
  const queryClient = useQueryClient();
  const createRoleForm = useRef<HTMLFormElement>(null);
  const [selectedRoleCodes, setSelectedRoleCodes] = useState<string[]>([]);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [isCreateRoleOpen, setIsCreateRoleOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleView | null>(null);
  const [editingStaff, setEditingStaff] = useState<StaffMemberView | null>(null);
  const [editingStaffRoleCodes, setEditingStaffRoleCodes] = useState<string[]>([]);
  const [editingStaffPermissionOverrides, setEditingStaffPermissionOverrides] = useState<
    Record<string, boolean>
  >({});
  const [staffRemovalCandidate, setStaffRemovalCandidate] = useState<StaffMemberView | null>(null);
  const account = useQuery({
    queryKey: ["current-staff-member"],
    queryFn: getCurrentStaffMember,
  });
  const management = useQuery({
    queryKey: ["staff-management"],
    queryFn: getStaffManagement,
  });
  const accountMutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      const form = document.getElementById("account-form") as HTMLFormElement | null;
      form?.reset();
    },
  });
  const createStaffMutation = useMutation({
    mutationFn: createStaffMember,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
      setSelectedRoleCodes([]);
      const form = document.getElementById("create-staff-form") as HTMLFormElement | null;
      form?.reset();
    },
  });
  const createRoleMutation = useMutation({
    mutationFn: createRole,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
      setSelectedPermissions([]);
      createRoleForm.current?.reset();
      setIsCreateRoleOpen(false);
    },
  });
  const updateRolePermissionsMutation = useMutation({
    mutationFn: updateRolePermissions,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
    },
  });
  const updateRoleDetailsMutation = useMutation({
    mutationFn: updateRoleDetails,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
      setEditingRole(null);
    },
  });
  const deleteRoleMutation = useMutation({
    mutationFn: deleteRole,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
    },
  });
  const updateStaffAccessMutation = useMutation({
    mutationFn: updateFacilityStaffAccess,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
      setEditingStaff(null);
    },
  });
  const removeStaffMutation = useMutation({
    mutationFn: removeStaffFromFacility,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
      setStaffRemovalCandidate(null);
    },
  });

  function submitAccount(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    accountMutation.mutate(String(form.get("newPassword")));
  }

  function submitStaff(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createStaffMutation.mutate({
      email: String(form.get("email")).trim(),
      roleCodes: selectedRoleCodes,
    });
  }

  function submitRole(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createRoleMutation.mutate({
      code: String(form.get("code")).trim().toUpperCase().replaceAll(" ", "_"),
      displayName: String(form.get("displayName")).trim(),
      description: String(form.get("description")).trim(),
      permissionCodes: selectedPermissions,
    });
  }

  function submitEditedRole(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingRole) return;
    const form = new FormData(event.currentTarget);
    updateRoleDetailsMutation.mutate({
      roleCode: editingRole.code,
      displayName: String(form.get("displayName")).trim(),
      description: String(form.get("description")).trim(),
    });
  }

  function submitStaffAccess(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingStaff) return;
    updateStaffAccessMutation.mutate({
      email: editingStaff.email,
      roleCodes: editingStaffRoleCodes,
      permissionOverrides: editingStaffPermissionOverrides,
    });
  }

  function openRoleEditor(role: RoleView) {
    updateRoleDetailsMutation.reset();
    setEditingRole(role);
  }

  function openStaffEditor(member: StaffMemberView) {
    updateStaffAccessMutation.reset();
    setEditingStaff(member);
    setEditingStaffRoleCodes(member.roles);
    setEditingStaffPermissionOverrides(member.permissionOverrides ?? {});
  }

  function confirmDeleteRole(role: RoleView) {
    const confirmed = window.confirm(
      `Delete the "${role.displayName}" role at this facility? This removes it from staff assignments here.`,
    );
    if (confirmed) deleteRoleMutation.mutate(role.code);
  }

  function requestStaffRemoval(member: StaffMemberView) {
    removeStaffMutation.reset();
    setStaffRemovalCandidate(member);
  }

  function setRolePermission(roleCode: string, permissionCode: string, enabled: boolean) {
    const role = management.data?.roles.find((candidate) => candidate.code === roleCode);
    if (!role) return;
    const permissionCodes = enabled
      ? [...role.permissions, permissionCode]
      : role.permissions.filter((code) => code !== permissionCode);
    updateRolePermissionsMutation.mutate({ roleCode, permissionCodes });
  }

  function toggleValue(values: string[], setValues: (next: string[]) => void, value: string) {
    setValues(
      values.includes(value) ? values.filter((item) => item !== value) : [...values, value],
    );
  }

  function setPermissionOverride(permissionCode: string, value: string) {
    setEditingStaffPermissionOverrides((current) => {
      const next = { ...current };
      if (value === "inherit") delete next[permissionCode];
      else next[permissionCode] = value === "grant";
      return next;
    });
  }

  const hasDirectGrant = Object.values(editingStaffPermissionOverrides).some(Boolean);
  const mayGrant = (permission: string) =>
    management.data?.delegablePermissions?.includes(permission) ?? false;
  const mayAssign = (role: RoleView) =>
    (role.code !== "ADMIN" || !!management.data?.canAssignAdmin) &&
    role.permissions.every(mayGrant);

  return (
    <section className="admin-staff">
      <header>
        <h2 className="admin-staff__title">Staff and Roles</h2>
        <p className="admin-staff__intro">
          Staff assignments apply to this facility. Role definitions and their permissions are
          shared across facilities.
        </p>
      </header>

      <section className="admin-staff__panel">
        <h3 className="admin-staff__panel-title">My account</h3>
        <p className="admin-staff__copy">
          Signed in as {account.data?.email ?? "…"}. Your password is managed by Supabase Auth.
        </p>
        {account.isPending && <p className="admin-staff__loading">Loading account…</p>}
        {account.isError && (
          <p
            role="alert"
            className="admin-staff__error"
          >
            Could not load your account.
          </p>
        )}
        {account.data && (
          <form
            id="account-form"
            onSubmit={submitAccount}
            className="admin-staff__form-grid admin-staff__account-form"
          >
            <label className="admin-staff__label">
              New Password
              <input
                name="newPassword"
                type="password"
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className="admin-staff__input"
              />
            </label>
            <div>
              <button
                type="submit"
                disabled={accountMutation.isPending}
                className="admin-staff__button admin-staff__button--primary"
              >
                {accountMutation.isPending ? "Saving…" : "Change Password"}
              </button>
            </div>
            {accountMutation.isSuccess && (
              <p
                role="status"
                className="admin-staff__success"
              >
                Password changed.
              </p>
            )}
            {accountMutation.isError && (
              <p
                role="alert"
                className="admin-staff__error"
              >
                {accountMutation.error instanceof Error && accountMutation.error.message
                  ? accountMutation.error.message
                  : "Could not change your password."}
              </p>
            )}
          </form>
        )}
      </section>

      {management.isPending && <p className="admin-staff__loading">Loading staff and roles…</p>}
      {management.isError && (
        <p
          role="alert"
          className="admin-staff__error"
        >
          {axios.isAxiosError(management.error) && management.error.response?.status === 403
            ? "You do not have permission to manage staff and roles at this facility."
            : "Could not load staff and role information."}
        </p>
      )}

      {management.data && (
        <>
          <section className="admin-staff__panel">
            <h3 className="admin-staff__panel-title">Add or Approve Staff</h3>
            <p className="admin-staff__copy">
              Give an email roles at this facility. If they are already assigned here, the selected
              roles are added to their existing access. If they have not signed up yet, the roles
              are ready when they do.
            </p>
            <form
              id="create-staff-form"
              onSubmit={submitStaff}
              className="admin-staff__form"
            >
              <div className="admin-staff__form-grid">
                <label className="admin-staff__label">
                  Email
                  <input
                    name="email"
                    type="email"
                    required
                    maxLength={320}
                    className="admin-staff__input"
                  />
                </label>
              </div>
              <fieldset>
                <legend className="admin-staff__legend">Facility Roles</legend>
                <div className="admin-staff__role-options">
                  {management.data.roles.map((role) => (
                    <label
                      key={role.code}
                      className="admin-staff__check-label"
                    >
                      <input
                        type="checkbox"
                        disabled={!mayAssign(role)}
                        checked={selectedRoleCodes.includes(role.code)}
                        onChange={() =>
                          toggleValue(selectedRoleCodes, setSelectedRoleCodes, role.code)
                        }
                      />
                      {role.displayName} ({role.code})
                    </label>
                  ))}
                </div>
              </fieldset>
              <button
                type="submit"
                disabled={createStaffMutation.isPending || selectedRoleCodes.length === 0}
                className="admin-staff__button admin-staff__button--primary"
              >
                {createStaffMutation.isPending ? "Saving…" : "Add or Approve Staff"}
              </button>
              {createStaffMutation.isError && (
                <p
                  role="alert"
                  className="admin-staff__error"
                >
                  {errorText(createStaffMutation.error, "Could not create staff account.")}
                </p>
              )}
              {createStaffMutation.isSuccess && (
                <p
                  role="status"
                  className="admin-staff__success"
                >
                  Staff access updated.
                </p>
              )}
            </form>
          </section>

          <section className="admin-staff__panel">
            <div className="admin-staff__section-header">
              <div>
                <h3 className="admin-staff__panel-title">Role Permissions</h3>
                <p className="admin-staff__copy">
                  Each row is an activity and each column is a role. Changes apply only at this
                  facility. You can grant only permissions you hold here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  createRoleMutation.reset();
                  setSelectedPermissions([]);
                  setIsCreateRoleOpen(true);
                }}
                className="admin-staff__button admin-staff__button--primary"
              >
                Create role
              </button>
            </div>
            {updateRolePermissionsMutation.isError && (
              <p
                role="alert"
                className="admin-staff__error"
              >
                {errorText(
                  updateRolePermissionsMutation.error,
                  "Could not update role permissions.",
                )}
              </p>
            )}
            {deleteRoleMutation.isError && (
              <p
                role="alert"
                className="admin-staff__error"
              >
                {errorText(deleteRoleMutation.error, "Could not delete the role.")}
              </p>
            )}
            {deleteRoleMutation.isSuccess && (
              <p
                role="status"
                className="admin-staff__success"
              >
                Role deleted from this facility's assignments.
              </p>
            )}
            {management.data.roles.length === 0 ? (
              <p className="admin-staff__empty">No roles are available.</p>
            ) : (
              <div className="admin-staff__table-wrap">
                <table className="admin-staff__table">
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="admin-staff__role-activity"
                      >
                        Activity
                      </th>
                      {management.data.roles.map((role) => (
                        <th
                          key={role.code}
                          scope="col"
                          className="admin-staff__role-header"
                        >
                          <span className="block font-semibold">{role.displayName}</span>
                          <span className="mt-1 block text-xs font-normal text-gray-500">
                            {role.code}
                          </span>
                          {role.code !== "ADMIN" && (
                            <span className="mt-2 flex justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => openRoleEditor(role)}
                                className="admin-staff__small-button"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => confirmDeleteRole(role)}
                                disabled={deleteRoleMutation.isPending}
                                className="admin-staff__small-button admin-staff__small-button--danger"
                              >
                                Delete
                              </button>
                            </span>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {management.data.permissions.map((permission) => (
                      <tr key={permission.code}>
                        <th
                          scope="row"
                          className="admin-staff__role-activity"
                        >
                          <span className="block">{permission.code}</span>
                          {permission.description && (
                            <span className="mt-1 block max-w-xs text-xs font-normal text-gray-500">
                              {permission.description}
                            </span>
                          )}
                        </th>
                        {management.data.roles.map((role) => (
                          <td
                            key={role.code}
                            className="admin-staff__cell"
                          >
                            <input
                              type="checkbox"
                              aria-label={`${role.displayName}: ${permission.code}`}
                              checked={role.permissions.includes(permission.code)}
                              disabled={
                                role.code === "ADMIN" ||
                                !mayGrant(permission.code) ||
                                updateRolePermissionsMutation.isPending
                              }
                              onChange={(event) =>
                                setRolePermission(role.code, permission.code, event.target.checked)
                              }
                              className="size-4 cursor-pointer accent-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-staff__panel">
            <h3 className="admin-staff__panel-title admin-staff__panel-title--spaced">
              Staff at This Facility
            </h3>
            {management.data.staff.length === 0 ? (
              <p className="admin-staff__empty">No staff members are assigned to this facility.</p>
            ) : (
              <ul className="admin-staff__staff-list">
                {management.data.staff.map((member) => (
                  <li
                    key={member.email}
                    className="admin-staff__staff-member"
                  >
                    <div>
                      <span className="admin-staff__staff-email">{member.email}</span>
                      <span className="admin-staff__staff-roles">{member.roles.join(", ")}</span>
                    </div>
                    <div className="admin-staff__staff-actions">
                      <button
                        type="button"
                        onClick={() => openStaffEditor(member)}
                        disabled={!member.canManage}
                        title={
                          !member.canManage
                            ? "Only an administrator can manage this staff member."
                            : undefined
                        }
                        className="admin-staff__small-button"
                      >
                        Edit access
                      </button>
                      <button
                        type="button"
                        onClick={() => requestStaffRemoval(member)}
                        disabled={removeStaffMutation.isPending || !member.canManage}
                        title={
                          !member.canManage
                            ? "Only an administrator can manage this staff member."
                            : undefined
                        }
                        className="admin-staff__small-button admin-staff__small-button--danger"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {updateStaffAccessMutation.isError && (
              <p
                role="alert"
                className="admin-staff__error"
              >
                {errorText(updateStaffAccessMutation.error, "Could not update staff access.")}
              </p>
            )}
            {removeStaffMutation.isError && (
              <p
                role="alert"
                className="admin-staff__error"
              >
                {errorText(removeStaffMutation.error, "Could not remove staff from this facility.")}
              </p>
            )}
            {removeStaffMutation.isSuccess && (
              <p
                role="status"
                className="admin-staff__success"
              >
                Staff member removed from this facility.
              </p>
            )}
          </section>
        </>
      )}
      {editingRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-role-title"
            className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl"
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2
                  id="edit-role-title"
                  className="text-xl font-semibold"
                >
                  Edit role
                </h2>
                <p className="mt-1 text-sm text-gray-600">{editingRole.code}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRole(null)}
                aria-label="Close"
                className="rounded p-1 text-gray-600 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>
            <form
              key={editingRole.code}
              onSubmit={submitEditedRole}
              className="space-y-4"
            >
              <label className="block text-sm font-medium">
                Role name
                <input
                  name="displayName"
                  required
                  maxLength={100}
                  defaultValue={editingRole.displayName}
                  className="mt-1 h-10 w-full rounded-md border px-3 font-normal"
                />
              </label>
              <label className="block text-sm font-medium">
                Description
                <textarea
                  name="description"
                  maxLength={2000}
                  rows={3}
                  defaultValue={editingRole.description ?? ""}
                  className="mt-1 w-full rounded-md border px-3 py-2 font-normal"
                />
              </label>
              {updateRoleDetailsMutation.isError && (
                <p
                  role="alert"
                  className="text-sm text-red-600"
                >
                  {errorText(updateRoleDetailsMutation.error, "Could not update the role.")}
                </p>
              )}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingRole(null)}
                  className="rounded-md border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateRoleDetailsMutation.isPending}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {updateRoleDetailsMutation.isPending ? "Saving…" : "Save role"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-staff-roles-title"
            className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl"
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2
                  id="edit-staff-roles-title"
                  className="text-xl font-semibold"
                >
                  Edit Facility Access
                </h2>
                <p className="mt-1 text-sm text-gray-600">{editingStaff.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                aria-label="Close"
                className="rounded p-1 text-gray-600 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>
            <form
              onSubmit={submitStaffAccess}
              className="space-y-4"
            >
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Roles at This Facility</legend>
                <div className="space-y-2">
                  {management.data?.roles.map((role) => (
                    <label
                      key={role.code}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        disabled={!mayAssign(role)}
                        checked={editingStaffRoleCodes.includes(role.code)}
                        onChange={() =>
                          toggleValue(editingStaffRoleCodes, setEditingStaffRoleCodes, role.code)
                        }
                      />
                      {role.displayName} ({role.code})
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1 text-sm font-medium">
                  Individual Permission Overrides
                </legend>
                <p className="mb-2 text-xs text-gray-600">
                  Inherit uses the selected roles. Grant or deny affects only this person at this
                  facility.
                </p>
                <div className="max-h-64 overflow-y-auto rounded-md border">
                  {management.data?.permissions.map((permission) => (
                    <label
                      key={permission.code}
                      className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-3 border-b px-3 py-2 text-sm last:border-b-0"
                    >
                      <span>
                        <span className="font-medium">{permission.code}</span>
                        {permission.description && (
                          <span className="block text-xs text-gray-500">
                            {permission.description}
                          </span>
                        )}
                      </span>
                      <select
                        aria-label={`${permission.code} override`}
                        value={
                          editingStaffPermissionOverrides[permission.code] === undefined
                            ? "inherit"
                            : editingStaffPermissionOverrides[permission.code]
                              ? "grant"
                              : "deny"
                        }
                        onChange={(event) =>
                          setPermissionOverride(permission.code, event.target.value)
                        }
                        className="h-9 rounded-md border px-2 text-sm"
                      >
                        <option value="inherit">Inherit</option>
                        <option
                          value="grant"
                          disabled={!mayGrant(permission.code)}
                        >
                          Grant
                        </option>
                        <option value="deny">Deny</option>
                      </select>
                    </label>
                  ))}
                </div>
              </fieldset>
              {updateStaffAccessMutation.isError && (
                <p
                  role="alert"
                  className="text-sm text-red-600"
                >
                  {errorText(updateStaffAccessMutation.error, "Could not update staff access.")}
                </p>
              )}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="rounded-md border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    updateStaffAccessMutation.isPending ||
                    (editingStaffRoleCodes.length === 0 && !hasDirectGrant)
                  }
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {updateStaffAccessMutation.isPending ? "Saving…" : "Save Access"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isCreateRoleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-role-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2
                  id="create-role-title"
                  className="text-xl font-semibold"
                >
                  Create role
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  Role codes must be unique. This role applies only at this facility.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateRoleOpen(false)}
                aria-label="Close"
                className="rounded p-1 text-gray-600 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>
            <form
              ref={createRoleForm}
              onSubmit={submitRole}
              className="space-y-4"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <label className="text-sm font-medium">
                  Role code
                  <input
                    name="code"
                    required
                    maxLength={100}
                    pattern="[A-Za-z][A-Za-z0-9_ ]{1,99}"
                    placeholder="PROGRAM_MANAGER"
                    className="mt-1 h-10 w-full rounded-md border px-3 font-normal"
                  />
                </label>
                <label className="text-sm font-medium">
                  Role name
                  <input
                    name="displayName"
                    required
                    maxLength={100}
                    className="mt-1 h-10 w-full rounded-md border px-3 font-normal"
                  />
                </label>
              </div>
              <label className="block text-sm font-medium">
                Description
                <textarea
                  name="description"
                  maxLength={2000}
                  rows={2}
                  className="mt-1 w-full rounded-md border px-3 py-2 font-normal"
                />
              </label>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  Activities this role can perform
                </legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {management.data?.permissions.map((permission) => (
                    <label
                      key={permission.code}
                      className="flex cursor-pointer items-start gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        disabled={!mayGrant(permission.code)}
                        checked={selectedPermissions.includes(permission.code)}
                        onChange={() =>
                          toggleValue(selectedPermissions, setSelectedPermissions, permission.code)
                        }
                      />
                      <span>
                        <span className="font-medium">{permission.code}</span>
                        {permission.description && (
                          <span className="block text-xs text-gray-500">
                            {permission.description}
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {createRoleMutation.isError && (
                <p
                  role="alert"
                  className="text-sm text-red-600"
                >
                  {errorText(createRoleMutation.error, "Could not create role.")}
                </p>
              )}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCreateRoleOpen(false)}
                  className="rounded-md border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createRoleMutation.isPending || selectedPermissions.length === 0}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {createRoleMutation.isPending ? "Creating…" : "Create role"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {staffRemovalCandidate && (
        <div
          className="admin-dialog-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-staff-title"
        >
          <section className="admin-dialog">
            <h2
              id="remove-staff-title"
              className="admin-dialog__title"
            >
              Remove staff member?
            </h2>
            <p className="admin-dialog__copy">
              Remove {staffRemovalCandidate.email} from this facility? Their account and assignments
              at other facilities will remain.
            </p>
            <div className="admin-dialog__actions">
              <button
                type="button"
                onClick={() => setStaffRemovalCandidate(null)}
                disabled={removeStaffMutation.isPending}
                className="admin-dialog__button admin-dialog__button--cancel"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => removeStaffMutation.mutate(staffRemovalCandidate.email)}
                disabled={removeStaffMutation.isPending}
                className="admin-dialog__button admin-dialog__button--remove"
              >
                {removeStaffMutation.isPending ? "Removing…" : "Remove staff"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
