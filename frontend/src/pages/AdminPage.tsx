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
import EventManagement from "./admin/EventManagement";
import "./admin/admin.css";

interface FormState {
  name: string;
  address: string;
  binCount: string;
  suspensionRules: {
    key: number;
    reason: string;
    durationYears: string;
    durationMonths: string;
    durationDays: string;
    indefinite: boolean;
  }[];
}

function toForm(data: FacilityConfiguration): FormState {
  return {
    name: data.name,
    address: data.address ?? "",
    binCount: data.binCount != null ? String(data.binCount) : "",
    suspensionRules: data.suspensionRules.map((rule, i) => ({
      key: i,
      reason: rule.reason,
      durationYears: String(rule.durationYears ?? 0),
      durationMonths: String(rule.durationMonths ?? 0),
      durationDays: String(rule.durationDaysExtra ?? rule.durationDays),
      indefinite: rule.indefinite ?? false,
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

  function updateRule(
    index: number,
    field: "reason" | "durationYears" | "durationMonths" | "durationDays",
    value: string,
  ) {
    onEdit();
    setForm((prev) => ({
      ...prev,
      suspensionRules: prev.suspensionRules.map((rule, i) =>
        i === index ? { ...rule, [field]: value } : rule,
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
        {
          key: keyCounter.current++,
          reason: "",
          durationYears: "0",
          durationMonths: "0",
          durationDays: "0",
          indefinite: false,
        },
      ],
    }));
  }

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload: FacilityConfiguration = {
      name: form.name.trim(),
      address: form.address.trim() || null,
      binCount: form.binCount === "" ? null : Number(form.binCount),
      dinnerCutoffTime: initial.dinnerCutoffTime,
      suspensionRules: form.suspensionRules
        .filter((rule) => rule.reason.trim() !== "" || rule.durationDays !== "")
        .map((rule) => ({
          reason: rule.reason.trim(),
          durationDays: Number(rule.durationDays),
          durationYears: Number(rule.durationYears),
          durationMonths: Number(rule.durationMonths),
          durationDaysExtra: Number(rule.durationDays),
          indefinite: rule.indefinite,
        })),
    };
    onSave(payload);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="admin-config-form"
    >
      <section className="admin-config-section">
        <h2 className="admin-config-section__title">Facility Configuration</h2>
        <div className="admin-config-grid">
          <div>
            <label
              htmlFor="facility-name"
              className="admin-config-label"
            >
              Facility name
            </label>
            <input
              id="facility-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => {
                onEdit();
                setForm((prev) => ({ ...prev, name: e.target.value }));
              }}
              className="admin-config-input"
            />
          </div>
          <div>
            <label
              htmlFor="facility-address"
              className="admin-config-label"
            >
              Address
            </label>
            <input
              id="facility-address"
              type="text"
              value={form.address}
              onChange={(e) => {
                onEdit();
                setForm((prev) => ({ ...prev, address: e.target.value }));
              }}
              className="admin-config-input"
            />
          </div>
          <div>
            <label
              htmlFor="facility-bin-count"
              className="admin-config-label"
            >
              Number of storage bins
            </label>
            <input
              id="facility-bin-count"
              type="number"
              required
              min={0}
              max={1000}
              value={form.binCount}
              onChange={(e) => {
                onEdit();
                setForm((prev) => ({ ...prev, binCount: e.target.value }));
              }}
              className="admin-config-input"
              aria-describedby="facility-bin-count-help"
            />
            <p
              id="facility-bin-count-help"
              className="admin-config-section__description"
            >
              Reducing capacity retires available, unallocated bins and preserves their history.
              Bins in use or assigned to a program must be released first.
            </p>
          </div>
        </div>
      </section>

      <section className="admin-config-section">
        <h2 className="admin-config-section__title">Suspension Rules</h2>
        <p className="admin-config-section__description">
          Standard suspension length for each kind of incident. Staff will see these when applying a
          suspension.
        </p>

        {form.suspensionRules.length === 0 ? (
          <p className="admin-page__muted">No suspension rules yet.</p>
        ) : (
          <table className="admin-config-rules">
            <thead>
              <tr>
                <th>Incident / reason</th>
                <th>Length</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {form.suspensionRules.map((rule, index) => (
                <tr key={rule.key}>
                  <td>
                    <input
                      type="text"
                      value={rule.reason}
                      aria-label={`Suspension reason ${index + 1}`}
                      onChange={(e) => updateRule(index, "reason", e.target.value)}
                      className="admin-config-rule-input"
                    />
                  </td>
                  <td>
                    <div className="admin-config-suspension-length">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={rule.durationYears}
                        disabled={rule.indefinite}
                        aria-label={`Suspension length in years ${index + 1}`}
                        onChange={(e) => updateRule(index, "durationYears", e.target.value)}
                        className="admin-config-rule-input admin-config-rule-input--duration"
                      />
                      <span>years</span>
                      <input
                        type="number"
                        min={0}
                        max={1200}
                        value={rule.durationMonths}
                        disabled={rule.indefinite}
                        aria-label={`Suspension length in months ${index + 1}`}
                        onChange={(e) => updateRule(index, "durationMonths", e.target.value)}
                        className="admin-config-rule-input admin-config-rule-input--duration"
                      />
                      <span>months</span>
                      <input
                        type="number"
                        min={0}
                        max={36500}
                        value={rule.durationDays}
                        disabled={rule.indefinite}
                        aria-label={`Suspension length in days ${index + 1}`}
                        onChange={(e) => updateRule(index, "durationDays", e.target.value)}
                        className="admin-config-rule-input admin-config-rule-input--duration"
                      />
                      <span>days</span>
                      <label className="admin-config-suspension-indefinite">
                        <input
                          type="checkbox"
                          checked={rule.indefinite}
                          onChange={(e) => {
                            onEdit();
                            setForm((prev) => ({
                              ...prev,
                              suspensionRules: prev.suspensionRules.map((item, i) =>
                                i === index ? { ...item, indefinite: e.target.checked } : item,
                              ),
                            }));
                          }}
                        />
                        Indefinite
                      </label>
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => setRuleToRemove(index)}
                      className="admin-config-button admin-config-button--remove"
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
          className="admin-config-button admin-config-button--add"
        >
          Add rule
        </button>
      </section>

      <div className="admin-config-actions">
        <button
          type="submit"
          disabled={isPending || !form.name.trim()}
          className="admin-config-button admin-config-button--save"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
      </div>
      {ruleToRemove !== null && (
        <div
          className="admin-dialog-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-rule-title"
        >
          <section className="admin-dialog">
            <h2
              id="remove-rule-title"
              className="admin-dialog__title"
            >
              Remove suspension rule?
            </h2>
            <p className="admin-dialog__copy">
              This removes the rule from the pending facility configuration. Select Save to apply
              the change.
            </p>
            <div className="admin-dialog__actions">
              <button
                type="button"
                onClick={() => setRuleToRemove(null)}
                className="admin-dialog__button admin-dialog__button--cancel"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  removeRule(ruleToRemove);
                  setRuleToRemove(null);
                }}
                className="admin-dialog__button admin-dialog__button--remove"
              >
                Remove rule
              </button>
            </div>
          </section>
        </div>
      )}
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
    onSuccess: async (saved) => {
      queryClient.setQueryData(["facility-configuration"], saved);
      queryClient.setQueryData(["suspension-rules"], saved.suspensionRules);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", "bin-summary"] }),
      ]);
      setFormKey((k) => k + 1);
    },
  });

  if (access.isPending) {
    return (
      <main className="admin-page">
        <p className="admin-page__muted">Checking administration access…</p>
      </main>
    );
  }

  if (
    access.isError ||
    !access.data ||
    (!access.data.canConfigureFacility && !access.data.canManageStaff)
  ) {
    return (
      <main className="admin-page admin-page__stack">
        <h1 className="admin-page__title">Admin</h1>
        <p
          role="alert"
          className="admin-page__error"
        >
          You do not have permission to view administration tools.
        </p>
      </main>
    );
  }

  return (
    <main className="admin-page admin-page__stack">
      <h1 className="admin-page__title">Admin</h1>
      <p className="admin-page__intro">
        Facility settings and suspension rules. Changes apply to this facility only.
      </p>

      {access.data.canConfigureFacility && (
        <>
          {configuration.isPending && <p className="admin-page__muted">Loading configuration…</p>}
          {configuration.isError && (
            <p
              role="alert"
              className="admin-page__error"
            >
              {axios.isAxiosError(configuration.error) &&
              configuration.error.response?.status === 403
                ? "You do not have permission to change facility settings."
                : "Could not load the facility configuration."}
            </p>
          )}
          {configuration.data && (
            <>
              <AdminConfigurationForm
                key={formKey}
                initial={configuration.data}
                onSave={mutation.mutate}
                onEdit={mutation.reset}
                isPending={mutation.isPending}
              />
              {mutation.isSuccess && (
                <p
                  role="status"
                  className="admin-page__success"
                >
                  Configuration saved.
                </p>
              )}
              {mutation.isError && (
                <p
                  role="alert"
                  className="admin-page__error"
                >
                  {axios.isAxiosError(mutation.error) &&
                  typeof mutation.error.response?.data?.message === "string"
                    ? mutation.error.response.data.message
                    : "Could not save the configuration."}
                </p>
              )}
              <EventManagement />
            </>
          )}
        </>
      )}
      {access.data.canManageStaff && <StaffRoleManagement />}
    </main>
  );
}
