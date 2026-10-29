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
  updateFacilityStaffRoles,
  updateRoleDetails,
  updateRolePermissions,
  updateOwnAccount,
  type RoleView,
  type StaffMemberView,
} from "../../api/staffManagementApi";
import { clearCsrfToken } from "../../services/api";
import { getCurrentStaffMember } from "../../services/auth";
import { useNavigate } from "@tanstack/react-router";

function errorText(error: unknown, fallback: string) {
  if (axios.isAxiosError(error) && typeof error.response?.data?.message === "string") {
    return error.response.data.message;
  }
  return fallback;
}

export default function StaffRoleManagement() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const createRoleForm = useRef<HTMLFormElement>(null);
  const [selectedRoleCodes, setSelectedRoleCodes] = useState<string[]>([]);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [isCreateRoleOpen, setIsCreateRoleOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleView | null>(null);
  const [editingStaff, setEditingStaff] = useState<StaffMemberView | null>(null);
  const [editingStaffRoleCodes, setEditingStaffRoleCodes] = useState<string[]>([]);
  const account = useQuery({
    queryKey: ["current-staff-member"],
    queryFn: getCurrentStaffMember,
  });
  const management = useQuery({
    queryKey: ["staff-management"],
    queryFn: getStaffManagement,
  });
  const accountMutation = useMutation({
    mutationFn: updateOwnAccount,
    onSuccess: async () => {
      clearCsrfToken();
      await queryClient.clear();
      await navigate({ to: "/login" });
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
  const updateStaffRolesMutation = useMutation({
    mutationFn: updateFacilityStaffRoles,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
      setEditingStaff(null);
    },
  });
  const removeStaffMutation = useMutation({
    mutationFn: removeStaffFromFacility,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
    },
  });

  function submitAccount(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    accountMutation.mutate({
      currentPassword: String(form.get("currentPassword")),
      email: String(form.get("email")).trim(),
      newPassword: String(form.get("newPassword") ?? "") || undefined,
    });
  }

  function submitStaff(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createStaffMutation.mutate({
      email: String(form.get("email")).trim(),
      password: String(form.get("password")),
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

  function submitStaffRoles(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingStaff) return;
    updateStaffRolesMutation.mutate({
      email: editingStaff.email,
      roleCodes: editingStaffRoleCodes,
    });
  }

  function openRoleEditor(role: RoleView) {
    updateRoleDetailsMutation.reset();
    setEditingRole(role);
  }

  function openStaffEditor(member: StaffMemberView) {
    updateStaffRolesMutation.reset();
    setEditingStaff(member);
    setEditingStaffRoleCodes(member.roles);
  }

  function confirmDeleteRole(role: RoleView) {
    const confirmed = window.confirm(
      `Delete the "${role.displayName}" role globally? This removes it from staff assignments at every facility.`,
    );
    if (confirmed) deleteRoleMutation.mutate(role.code);
  }

  function confirmRemoveStaff(member: StaffMemberView) {
    const confirmed = window.confirm(
      `Remove ${member.email} from this facility? Their account and assignments at other facilities will remain.`,
    );
    if (confirmed) removeStaffMutation.mutate(member.email);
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
    setValues(values.includes(value)
      ? values.filter((item) => item !== value)
      : [...values, value]);
  }

  return (
    <section className="space-y-6">
      <header>
        <h2 className="text-xl font-semibold text-gray-900">Staff and Roles</h2>
        <p className="mt-1 text-sm text-gray-600">
          Staff assignments apply to this facility. Role definitions and their permissions are shared across facilities.
        </p>
      </header>

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h3 className="mb-1 text-lg font-semibold">My account</h3>
        <p className="mb-4 text-sm text-gray-600">
          Confirm your current password to change your email or password. You’ll be signed out after saving.
        </p>
        {account.isPending && <p className="text-sm text-gray-500">Loading account…</p>}
        {account.isError && <p role="alert" className="text-sm text-red-600">Could not load your account.</p>}
        {account.data && <form onSubmit={submitAccount} className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium">Email
            <input name="email" type="email" required maxLength={320} defaultValue={account.data.email} className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
          </label>
          <label className="text-sm font-medium">Current password
            <input name="currentPassword" type="password" required maxLength={72} autoComplete="current-password" className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
          </label>
          <label className="text-sm font-medium">New password
            <input name="newPassword" type="password" minLength={12} maxLength={72} autoComplete="new-password" placeholder="Leave blank to keep current password" className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={accountMutation.isPending} className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50">
              {accountMutation.isPending ? "Saving…" : "Update account"}
            </button>
          </div>
          {accountMutation.isError && <p role="alert" className="text-sm text-red-600 md:col-span-2">{errorText(accountMutation.error, "Could not update your account.")}</p>}
        </form>}
      </section>

      {management.isPending && <p className="text-sm text-gray-500">Loading staff and roles…</p>}
      {management.isError && (
        <p role="alert" className="text-sm text-red-600">
          {axios.isAxiosError(management.error) && management.error.response?.status === 403
            ? "You do not have permission to manage staff and roles at this facility."
            : "Could not load staff and role information."}
        </p>
      )}

      {management.data && <>
        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-lg font-semibold">Create Staff Account</h3>
          <form id="create-staff-form" onSubmit={submitStaff} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium">Email
                <input name="email" type="email" required maxLength={320} className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
              </label>
              <label className="text-sm font-medium">Temporary password
                <input name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
              </label>
            </div>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Facility Roles</legend>
              <div className="flex flex-wrap gap-4">
                {management.data.roles.map((role) => <label key={role.code} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={selectedRoleCodes.includes(role.code)} onChange={() => toggleValue(selectedRoleCodes, setSelectedRoleCodes, role.code)} />
                  {role.displayName} ({role.code})
                </label>)}
              </div>
            </fieldset>
            <button type="submit" disabled={createStaffMutation.isPending || selectedRoleCodes.length === 0} className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {createStaffMutation.isPending ? "Creating…" : "Create Staff Account"}
            </button>
            {createStaffMutation.isError && <p role="alert" className="text-sm text-red-600">{errorText(createStaffMutation.error, "Could not create staff account.")}</p>}
            {createStaffMutation.isSuccess && <p role="status" className="text-sm text-green-700">Staff account created.</p>}
          </form>
        </section>

        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold">Role Permissions</h3>
              <p className="mt-1 text-sm text-gray-600">
                Each row is an activity and each column is a role. Role changes apply across facilities.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                createRoleMutation.reset();
                setSelectedPermissions([]);
                setIsCreateRoleOpen(true);
              }}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
            >
              Create role
            </button>
          </div>
          {updateRolePermissionsMutation.isError && <p role="alert" className="mb-3 text-sm text-red-600">
            {errorText(updateRolePermissionsMutation.error, "Could not update role permissions.")}
          </p>}
          {deleteRoleMutation.isError && <p role="alert" className="mb-3 text-sm text-red-600">
            {errorText(deleteRoleMutation.error, "Could not delete the role.")}
          </p>}
          {deleteRoleMutation.isSuccess && <p role="status" className="mb-3 text-sm text-green-700">
            Role deleted from all facility assignments.
          </p>}
          {management.data.roles.length === 0
            ? <p className="text-sm text-gray-500">No roles are available.</p>
            : <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead>
                    <tr>
                      <th scope="col" className="sticky left-0 z-10 min-w-56 border-b border-gray-200 bg-gray-50 px-3 py-3 font-semibold">
                        Activity
                      </th>
                      {management.data.roles.map((role) => <th key={role.code} scope="col" className="min-w-40 border-b border-gray-200 bg-gray-50 px-3 py-3 text-center">
                        <span className="block font-semibold">{role.displayName}</span>
                        <span className="mt-1 block text-xs font-normal text-gray-500">{role.code}</span>
                        {role.code !== "ADMIN" && <span className="mt-2 flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => openRoleEditor(role)}
                            className="rounded border border-gray-300 px-2 py-1 text-xs font-medium hover:bg-white"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmDeleteRole(role)}
                            disabled={deleteRoleMutation.isPending}
                            className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </span>}
                      </th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {management.data.permissions.map((permission) => <tr key={permission.code} className="border-b border-gray-100 last:border-0">
                      <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-3 font-medium">
                        <span className="block">{permission.code}</span>
                        {permission.description && <span className="mt-1 block max-w-xs text-xs font-normal text-gray-500">{permission.description}</span>}
                      </th>
                      {management.data.roles.map((role) => <td key={role.code} className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${role.displayName}: ${permission.code}`}
                          checked={role.permissions.includes(permission.code)}
                          disabled={role.code === "ADMIN" || updateRolePermissionsMutation.isPending}
                          onChange={(event) => setRolePermission(role.code, permission.code, event.target.checked)}
                          className="size-4 cursor-pointer accent-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </td>)}
                    </tr>)}
                  </tbody>
                </table>
              </div>}
        </section>

        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-lg font-semibold">Staff at This Facility</h3>
          {management.data.staff.length === 0
            ? <p className="text-sm text-gray-500">No staff members are assigned to this facility.</p>
            : <ul className="divide-y divide-gray-200">
                {management.data.staff.map((member) => <li key={member.email} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <span className="font-medium">{member.email}</span>
                    <span className="ml-3 text-gray-600">{member.roles.join(", ")}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openStaffEditor(member)}
                      className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                    >
                      Edit roles
                    </button>
                    <button
                      type="button"
                      onClick={() => confirmRemoveStaff(member)}
                      disabled={removeStaffMutation.isPending}
                      className="rounded border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                </li>)}
              </ul>}
          {updateStaffRolesMutation.isError && <p role="alert" className="mt-3 text-sm text-red-600">
            {errorText(updateStaffRolesMutation.error, "Could not update staff roles.")}
          </p>}
          {removeStaffMutation.isError && <p role="alert" className="mt-3 text-sm text-red-600">
            {errorText(removeStaffMutation.error, "Could not remove staff from this facility.")}
          </p>}
          {removeStaffMutation.isSuccess && <p role="status" className="mt-3 text-sm text-green-700">
            Staff member removed from this facility.
          </p>}
        </section>
      </>}
      {editingRole && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-role-title"
          className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl"
        >
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 id="edit-role-title" className="text-xl font-semibold">Edit role</h2>
              <p className="mt-1 text-sm text-gray-600">{editingRole.code}</p>
            </div>
            <button type="button" onClick={() => setEditingRole(null)} aria-label="Close" className="rounded p-1 text-gray-600 hover:bg-gray-100">
              <X size={20} />
            </button>
          </div>
          <form key={editingRole.code} onSubmit={submitEditedRole} className="space-y-4">
            <label className="block text-sm font-medium">Role name
              <input name="displayName" required maxLength={100} defaultValue={editingRole.displayName} className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
            </label>
            <label className="block text-sm font-medium">Description
              <textarea name="description" maxLength={2000} rows={3} defaultValue={editingRole.description ?? ""} className="mt-1 w-full rounded-md border px-3 py-2 font-normal" />
            </label>
            {updateRoleDetailsMutation.isError && <p role="alert" className="text-sm text-red-600">
              {errorText(updateRoleDetailsMutation.error, "Could not update the role.")}
            </p>}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setEditingRole(null)} className="rounded-md border px-4 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={updateRoleDetailsMutation.isPending} className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50">
                {updateRoleDetailsMutation.isPending ? "Saving…" : "Save role"}
              </button>
            </div>
          </form>
        </div>
      </div>}
      {editingStaff && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-staff-roles-title"
          className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl"
        >
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 id="edit-staff-roles-title" className="text-xl font-semibold">Edit Facility Roles</h2>
              <p className="mt-1 text-sm text-gray-600">{editingStaff.email}</p>
            </div>
            <button type="button" onClick={() => setEditingStaff(null)} aria-label="Close" className="rounded p-1 text-gray-600 hover:bg-gray-100">
              <X size={20} />
            </button>
          </div>
          <form onSubmit={submitStaffRoles} className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Roles at This Facility</legend>
              <div className="space-y-2">
                {management.data?.roles.map((role) => <label key={role.code} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={editingStaffRoleCodes.includes(role.code)}
                    onChange={() => toggleValue(editingStaffRoleCodes, setEditingStaffRoleCodes, role.code)}
                  />
                  {role.displayName} ({role.code})
                </label>)}
              </div>
            </fieldset>
            {updateStaffRolesMutation.isError && <p role="alert" className="text-sm text-red-600">
              {errorText(updateStaffRolesMutation.error, "Could not update staff roles.")}
            </p>}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setEditingStaff(null)} className="rounded-md border px-4 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={updateStaffRolesMutation.isPending || editingStaffRoleCodes.length === 0} className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                {updateStaffRolesMutation.isPending ? "Saving…" : "Save Roles"}
              </button>
            </div>
          </form>
        </div>
      </div>}
      {isCreateRoleOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-role-title"
          className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
        >
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 id="create-role-title" className="text-xl font-semibold">Create role</h2>
              <p className="mt-1 text-sm text-gray-600">
                Role codes must be unique. Permissions are shared across facilities.
              </p>
            </div>
            <button type="button" onClick={() => setIsCreateRoleOpen(false)} aria-label="Close" className="rounded p-1 text-gray-600 hover:bg-gray-100">
              <X size={20} />
            </button>
          </div>
          <form ref={createRoleForm} onSubmit={submitRole} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium">Role code
                <input name="code" required maxLength={100} pattern="[A-Za-z][A-Za-z0-9_ ]{1,99}" placeholder="PROGRAM_MANAGER" className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
              </label>
              <label className="text-sm font-medium">Role name
                <input name="displayName" required maxLength={100} className="mt-1 h-10 w-full rounded-md border px-3 font-normal" />
              </label>
            </div>
            <label className="block text-sm font-medium">Description
              <textarea name="description" maxLength={2000} rows={2} className="mt-1 w-full rounded-md border px-3 py-2 font-normal" />
            </label>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Activities this role can perform</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {management.data?.permissions.map((permission) => <label key={permission.code} className="flex cursor-pointer items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={selectedPermissions.includes(permission.code)} onChange={() => toggleValue(selectedPermissions, setSelectedPermissions, permission.code)} />
                  <span><span className="font-medium">{permission.code}</span>{permission.description && <span className="block text-xs text-gray-500">{permission.description}</span>}</span>
                </label>)}
              </div>
            </fieldset>
            {createRoleMutation.isError && <p role="alert" className="text-sm text-red-600">{errorText(createRoleMutation.error, "Could not create role.")}</p>}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setIsCreateRoleOpen(false)} className="rounded-md border px-4 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={createRoleMutation.isPending || selectedPermissions.length === 0} className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                {createRoleMutation.isPending ? "Creating…" : "Create role"}
              </button>
            </div>
          </form>
        </div>
      </div>}
    </section>
  );
}
