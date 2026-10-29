import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import {
  getFacilityConfiguration,
  updateFacilityConfiguration,
  type FacilityConfiguration,
} from "../api/facilityConfigurationApi";
import { getAdminAccess } from "../api/adminAccessApi";
import StaffRoleManagement from "./admin/StaffRoleManagement";

interface FormState {
  name: string;
  address: string;
  binCount: string;
  dinnerCutoffTime: string;
  suspensionRules: { key: number; reason: string; durationDays: string }[];
}

function toForm(data: FacilityConfiguration): FormState {
  return {
    name: data.name,
    address: data.address ?? "",
    binCount: data.binCount != null ? String(data.binCount) : "",
    dinnerCutoffTime: data.dinnerCutoffTime ?? "",
    suspensionRules: data.suspensionRules.map((rule, i) => ({
      key: i,
      reason: rule.reason,
      durationDays: String(rule.durationDays),
    })),
  };
}

function AdminConfigurationForm({
  initial,
  onSave,
  onEdit,
  isPending,
}: {
  initial: FacilityConfiguration;
  onSave: (config: FacilityConfiguration) => void;
  onEdit: () => void;
  isPending: boolean;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(initial));
  const keyCounter = useRef(initial.suspensionRules.length);
  const [ruleToRemove, setRuleToRemove] = useState<number | null>(null);

  function updateRule(index: number, field: "reason" | "durationDays", value: string) {
    onEdit();
    setForm((prev) => ({
      ...prev,
      suspensionRules: prev.suspensionRules.map((rule, i) =>
        i === index ? { ...rule, [field]: value } : rule
      ),
    }));
  }

  function removeRule(index: number) {
    onEdit();
    setForm((prev) => ({
      ...prev,
      suspensionRules: prev.suspensionRules.filter((_, i) => i !== index),
    }));
  }

  function addRule() {
    onEdit();
    setForm((prev) => ({
      ...prev,
      suspensionRules: [
        ...prev.suspensionRules,
        { key: keyCounter.current++, reason: "", durationDays: "" },
      ],
    }));
  }

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload: FacilityConfiguration = {
      name: form.name.trim(),
      address: form.address.trim() || null,
      binCount: form.binCount === "" ? null : Number(form.binCount),
      dinnerCutoffTime: form.dinnerCutoffTime === "" ? null : form.dinnerCutoffTime,
      suspensionRules: form.suspensionRules
        .filter((rule) => rule.reason.trim() !== "" || rule.durationDays !== "")
        .map((rule) => ({
          reason: rule.reason.trim(),
          durationDays: Number(rule.durationDays),
        })),
    };
    onSave(payload);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Facility configuration</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="facility-name" className="block text-sm font-medium">
              Facility name
            </label>
            <input
              id="facility-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => { onEdit(); setForm((prev) => ({ ...prev, name: e.target.value })); }}
              className="mt-1 h-10 w-full rounded-md border px-3"
            />
          </div>
          <div>
            <label htmlFor="facility-address" className="block text-sm font-medium">
              Address
            </label>
            <input
              id="facility-address"
              type="text"
              value={form.address}
              onChange={(e) => { onEdit(); setForm((prev) => ({ ...prev, address: e.target.value })); }}
              className="mt-1 h-10 w-full rounded-md border px-3"
            />
          </div>
          <div>
            <label htmlFor="facility-bin-count" className="block text-sm font-medium">
              Number of storage bins
            </label>
            <input
              id="facility-bin-count"
              type="number"
              min={0}
              max={1000}
              value={form.binCount}
              onChange={(e) => { onEdit(); setForm((prev) => ({ ...prev, binCount: e.target.value })); }}
              className="mt-1 h-10 w-full rounded-md border px-3"
            />
          </div>
          <div>
            <label htmlFor="facility-dinner-cutoff" className="block text-sm font-medium">
              Dinner cutoff time
            </label>
            <input
              id="facility-dinner-cutoff"
              type="time"
              value={form.dinnerCutoffTime}
              onChange={(e) => { onEdit(); setForm((prev) => ({ ...prev, dinnerCutoffTime: e.target.value })); }}
              className="mt-1 h-10 w-full rounded-md border px-3"
            />
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Suspension rules</h2>
        <p className="mb-4 text-sm text-gray-500">
          Standard suspension length for each kind of incident. Staff will see these when applying a suspension.
        </p>

        {form.suspensionRules.length === 0 ? (
          <p className="text-sm text-gray-500">No suspension rules yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="pb-2 font-medium">Incident / reason</th>
                <th className="pb-2 font-medium">Length (days)</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {form.suspensionRules.map((rule, index) => (
                <tr key={rule.key}>
                  <td className="py-1 pr-2">
                    <input
                      type="text"
                      value={rule.reason}
                      aria-label={`Suspension reason ${index + 1}`}
                      onChange={(e) => updateRule(index, "reason", e.target.value)}
                      className="h-9 w-full rounded-md border px-3"
                    />
                  </td>
                  <td className="py-1 pr-2">
                    <input
                      type="number"
                      min={0}
                      max={3650}
                      value={rule.durationDays}
                      aria-label={`Suspension length in days ${index + 1}`}
                      onChange={(e) => updateRule(index, "durationDays", e.target.value)}
                      className="h-9 w-28 rounded-md border px-3"
                    />
                  </td>
                  <td className="py-1">
                    <button
                      type="button"
                      onClick={() => setRuleToRemove(index)}
                      className="min-h-10 rounded border border-red-300 px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <button
          type="button"
          onClick={addRule}
          className="mt-4 rounded border px-3 py-1 text-sm hover:bg-gray-50"
        >
          Add rule
        </button>
      </section>

      <div>
        <button
          type="submit"
          disabled={isPending || !form.name.trim()}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
      </div>
      {ruleToRemove !== null && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="remove-rule-title">
        <section className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
          <h2 id="remove-rule-title" className="text-lg font-semibold">Remove suspension rule?</h2>
          <p className="mt-3 text-sm text-gray-700">This removes the rule from the pending facility configuration. Select Save to apply the change.</p>
          <div className="mt-5 flex justify-end gap-3">
            <button type="button" onClick={() => setRuleToRemove(null)} className="min-h-10 rounded border border-gray-300 px-3 text-sm font-medium hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={() => { removeRule(ruleToRemove); setRuleToRemove(null); }} className="min-h-10 rounded bg-red-700 px-3 text-sm font-medium text-white hover:bg-red-800">Remove rule</button>
          </div>
        </section>
      </div>}
    </form>
  );
}

export default function AdminPage() {
  const queryClient = useQueryClient();
  const [formKey, setFormKey] = useState(0);

  const access = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });
  const configuration = useQuery({
    queryKey: ["facility-configuration"],
    queryFn: getFacilityConfiguration,
    enabled: access.data?.canConfigureFacility === true,
  });

  const mutation = useMutation({
    mutationFn: updateFacilityConfiguration,
    onSuccess: (saved) => {
      queryClient.setQueryData(["facility-configuration"], saved);
      setFormKey((k) => k + 1);
    },
  });

  if (access.isPending) {
    return (
      <main className="w-full max-w-4xl space-y-6 p-6">
        <p className="text-sm text-gray-500">Checking administration access…</p>
      </main>
    );
  }

  if (access.isError || !access.data
      || (!access.data.canConfigureFacility && !access.data.canManageStaff)) {
    return (
      <main className="w-full max-w-4xl space-y-6 p-6">
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p role="alert" className="text-red-600">You do not have permission to view administration tools.</p>
      </main>
    );
  }

  return (
    <main className="w-full max-w-4xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <p className="text-sm text-gray-500">
        Facility settings and suspension rules. Changes apply to this facility only.
      </p>

      <AdminConfigurationForm
        key={formKey}
        initial={data}
        onSave={mutation.mutate}
        onEdit={mutation.reset}
        isPending={mutation.isPending}
      />

      {mutation.isSuccess && (
        <p role="status" className="text-green-600">Configuration saved.</p>
      )}

      {mutation.isError && (
        <p role="alert" className="text-red-600">
          {axios.isAxiosError(mutation.error) && typeof mutation.error.response?.data?.message === "string"
            ? mutation.error.response.data.message
            : "Could not save the configuration."}
        </p>
        {configuration.isPending && <p className="text-sm text-gray-500">Loading configuration…</p>}
        {configuration.isError && <p role="alert" className="text-red-600">
          {axios.isAxiosError(configuration.error) && configuration.error.response?.status === 403
            ? "You do not have permission to change facility settings."
            : "Could not load the facility configuration."}
        </p>}
        {configuration.data && <>
          <AdminConfigurationForm
            key={formKey}
            initial={configuration.data}
            onSave={mutation.mutate}
            isPending={mutation.isPending}
          />
          {mutation.isSuccess && <p role="status" className="text-green-600">Configuration saved.</p>}
          {mutation.isError && <p role="alert" className="text-red-600">
            {axios.isAxiosError(mutation.error) && typeof mutation.error.response?.data?.message === "string"
              ? mutation.error.response.data.message
              : "Could not save the configuration."}
          </p>}
        </>}
      </>}
      {access.data.canManageStaff && <StaffRoleManagement />}
    </main>
  );
}
