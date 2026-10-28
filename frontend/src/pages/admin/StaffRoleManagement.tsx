import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { X } from "lucide-react";
import {
  createRole,
  createStaffMember,
  getStaffManagement,
  updateRolePermissions,
  updateOwnAccount,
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
        <h2 className="text-xl font-semibold text-gray-900">Staff and roles</h2>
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
          <h3 className="mb-4 text-lg font-semibold">Create staff account</h3>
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
              <legend className="mb-2 text-sm font-medium">Facility roles</legend>
              <div className="flex flex-wrap gap-4">
                {management.data.roles.map((role) => <label key={role.code} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={selectedRoleCodes.includes(role.code)} onChange={() => toggleValue(selectedRoleCodes, setSelectedRoleCodes, role.code)} />
                  {role.displayName} ({role.code})
                </label>)}
              </div>
            </fieldset>
            <button type="submit" disabled={createStaffMutation.isPending || selectedRoleCodes.length === 0} className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {createStaffMutation.isPending ? "Creating…" : "Create staff account"}
            </button>
            {createStaffMutation.isError && <p role="alert" className="text-sm text-red-600">{errorText(createStaffMutation.error, "Could not create staff account.")}</p>}
            {createStaffMutation.isSuccess && <p role="status" className="text-sm text-green-700">Staff account created.</p>}
          </form>
        </section>

        <section className="rounded-lg border border-gray-200 bg-white p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold">Role permissions</h3>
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
          <h3 className="mb-4 text-lg font-semibold">Staff at this facility</h3>
          {management.data.staff.length === 0
            ? <p className="text-sm text-gray-500">No staff members are assigned to this facility.</p>
            : <ul className="divide-y divide-gray-200">
                {management.data.staff.map((member) => <li key={member.email} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                  <span className="font-medium">{member.email}</span>
                  <span className="text-gray-600">{member.roles.join(", ")}</span>
                </li>)}
              </ul>}
        </section>
      </>}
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
