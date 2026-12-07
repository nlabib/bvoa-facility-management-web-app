import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getGuestSuspensions,
  getSuspensionRuleOptions,
  createSuspension,
  liftSuspension,
  formatSuspensionDate,
  type CreateSuspensionInput,
  type Suspension,
} from "../../api/suspensionApi";
import { usePermissions } from "../../lib/usePermissions";
import "./guest-suspensions.css";
import { currentCalendarDate } from "../../features/guest-list/workflow";

function getStatus(s: Suspension, today: string): "active" | "lifted" | "ended" | "scheduled" {
  if (s.active) return "active";
  if (s.liftedAt) return "lifted";
  if (s.returnsOn !== null && s.returnsOn <= today) return "ended";
  return "scheduled";
}

export default function GuestSuspensionsPanel({ guestId }: { guestId: number }) {
  const queryClient = useQueryClient();
  const canUpdateGuest = usePermissions().can("GUEST_UPDATE");

  const {
    data: suspensions,
    isPending,
    isError,
  } = useQuery({
    queryKey: ["suspensions", guestId],
    queryFn: () => getGuestSuspensions(guestId),
  });

  const { data: rules } = useQuery({
    queryKey: ["suspension-rules"],
    queryFn: getSuspensionRuleOptions,
  });

  const [ruleIndex, setRuleIndex] = useState("");
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("");
  const [months, setMonths] = useState("");
  const [years, setYears] = useState("");
  const [indefinite, setIndefinite] = useState(false);
  const [startsOn, setStartsOn] = useState("");
  const [notes, setNotes] = useState("");
  const [suspensionToLift, setSuspensionToLift] = useState<number | null>(null);
  const [isApplyConfirmationOpen, setIsApplyConfirmationOpen] = useState(false);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["suspensions"] });
    queryClient.invalidateQueries({ queryKey: ["guests", "page"] });
  }

  const create = useMutation({
    mutationFn: (input: CreateSuspensionInput) => createSuspension(guestId, input),
    onSuccess: () => {
      invalidate();
      setIsApplyConfirmationOpen(false);
      setRuleIndex("");
      setReason("");
      setDays("");
      setMonths("");
      setYears("");
      setIndefinite(false);
      setMonths("");
      setYears("");
      setIndefinite(false);
      setStartsOn("");
      setNotes("");
    },
  });

  const lift = useMutation({
    mutationFn: liftSuspension,
    onSuccess: () => {
      invalidate();
      setSuspensionToLift(null);
    },
  });

  const activeSuspension = suspensions?.find((s) => s.active);
  const today = currentCalendarDate();

  function handleRuleChange(value: string) {
    create.reset();
    setRuleIndex(value);
    if (value === "") {
      setReason("");
      setDays("");
    } else {
      const idx = Number(value);
      const rule = rules?.[idx];
      if (rule) {
        setReason(rule.reason);
        setDays(String(rule.durationDaysExtra ?? rule.durationDays));
        setMonths(String(rule.durationMonths ?? 0));
        setYears(String(rule.durationYears ?? 0));
        setIndefinite(rule.indefinite ?? false);
      }
    }
  }

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsApplyConfirmationOpen(true);
  }

  function applySuspension() {
    create.mutate({
      reason: reason.trim(),
      durationDays: Number(days),
      durationMonths: Number(months),
      durationYears: Number(years),
      indefinite,
      startsOn: startsOn || null,
      notes: notes.trim() || null,
    });
  }

  return (
    <div className="space-y-6">
      {activeSuspension && (
        <div
          role="status"
          className="suspension-active-notice"
        >
          <p className="font-semibold">
            {activeSuspension.returnsOn === null
              ? "Suspended indefinitely"
              : `Suspended until ${formatSuspensionDate(activeSuspension.returnsOn)}`}
          </p>
          <p>
            Reason: {activeSuspension.reason}.{" "}
            {activeSuspension.returnsOn === null
              ? "The suspension remains active until it is lifted."
              : "The guest may call in or stay again from that date."}
          </p>
        </div>
      )}

      {canUpdateGuest && (
        <section className="ui-panel">
          <h2 className="suspension-section-title">Apply Suspension</h2>
          <form onSubmit={handleSubmit}>
            <div className="suspension-form-grid">
              <div>
                <label
                  htmlFor="suspension-rule"
                  className="ui-label"
                >
                  Standard rule
                </label>
                <select
                  id="suspension-rule"
                  value={ruleIndex}
                  onChange={(e) => handleRuleChange(e.target.value)}
                  className="ui-field"
                >
                  <option value="">Custom Reason</option>
                  {rules?.map((rule, index) => (
                    <option
                      key={index}
                      value={index}
                    >
                      {rule.reason} (
                      {rule.indefinite
                        ? "Indefinite"
                        : `${rule.durationYears ?? 0}y ${rule.durationMonths ?? 0}m ${rule.durationDaysExtra ?? rule.durationDays}d`}
                      )
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="suspension-reason"
                  className="ui-label"
                >
                  Reason
                </label>
                <input
                  id="suspension-reason"
                  type="text"
                  required
                  maxLength={255}
                  value={reason}
                  onChange={(e) => {
                    create.reset();
                    setReason(e.target.value);
                  }}
                  className="ui-field"
                />
              </div>
              <div className="md:col-span-2">
                <label className="ui-label">Length</label>
                <div className="suspension-duration">
                  {(
                    [
                      ["suspension-years", "Years", years, setYears, 100],
                      ["suspension-months", "Months", months, setMonths, 1200],
                      ["suspension-days", "Days", days, setDays, 36500],
                    ] as const
                  ).map(([id, label, value, setter, max]) => (
                    <label
                      key={id}
                      htmlFor={id}
                      className="text-xs text-gray-600"
                    >
                      {label}
                      <input
                        id={id}
                        type="number"
                        min={0}
                        max={max}
                        disabled={indefinite}
                        value={value}
                        onChange={(e) => {
                          create.reset();
                          setter(e.target.value);
                        }}
                        className="ui-field"
                      />
                    </label>
                  ))}
                </div>
                <label className="suspension-indefinite">
                  <input
                    type="checkbox"
                    checked={indefinite}
                    onChange={(e) => {
                      create.reset();
                      setIndefinite(e.target.checked);
                    }}
                  />
                  Indefinite suspension
                </label>
              </div>
              <div>
                <label
                  htmlFor="suspension-start"
                  className="ui-label"
                >
                  Starts on
                </label>
                <input
                  id="suspension-start"
                  type="date"
                  value={startsOn}
                  onChange={(e) => {
                    create.reset();
                    setStartsOn(e.target.value);
                  }}
                  className="ui-field"
                />
                <p className="suspension-date-hint">Leave blank to start today.</p>
              </div>
              <div className="md:col-span-2">
                <label
                  htmlFor="suspension-notes"
                  className="ui-label"
                >
                  Notes
                </label>
                <textarea
                  id="suspension-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => {
                    create.reset();
                    setNotes(e.target.value);
                  }}
                  className="suspension-notes"
                />
              </div>
            </div>

            <div className="mt-4">
              <button
                type="submit"
                disabled={
                  create.isPending ||
                  !reason.trim() ||
                  (!indefinite && Number(years) + Number(months) + Number(days) < 1)
                }
                className="ui-button-danger"
              >
                {create.isPending ? "Applying…" : "Apply Suspension"}
              </button>
            </div>

            {create.isError && (
              <p
                role="alert"
                className="mt-2 text-red-600"
              >
                Could not apply the suspension.
              </p>
            )}
            {create.isSuccess && (
              <p
                role="status"
                className="mt-2 text-green-600"
              >
                Suspension applied.
              </p>
            )}
          </form>
        </section>
      )}

      <section className="ui-panel">
        <h2 className="suspension-section-title">Suspension History</h2>

        {isPending && <p>Loading suspensions…</p>}
        {isError && (
          <p
            role="alert"
            className="text-red-600"
          >
            Could not load suspensions.
          </p>
        )}
        {suspensions && suspensions.length === 0 && <p>No suspensions recorded.</p>}

        {suspensions && suspensions.length > 0 && (
          <table className="ui-table-plain suspension-history">
            <thead>
              <tr>
                <th>Reason</th>
                <th>From</th>
                <th>Until</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {suspensions.map((s) => {
                const status = getStatus(s, today);
                const showLift =
                  canUpdateGuest && !s.liftedAt && (status === "active" || status === "scheduled");
                return (
                  <tr key={s.id}>
                    <td>
                      <span>{s.reason}</span>
                      {s.notes && <p className="text-xs text-gray-500">{s.notes}</p>}
                    </td>
                    <td>{formatSuspensionDate(s.startsOn)}</td>
                    <td>{formatSuspensionDate(s.returnsOn)}</td>
                    <td>
                      {status === "active" && (
                        <span className="font-medium text-red-700">Active</span>
                      )}
                      {status === "lifted" && s.liftedAt && (
                        <span>
                          Lifted {formatSuspensionDate(s.liftedAt)} by {s.liftedBy}
                        </span>
                      )}
                      {status === "ended" && <span>Ended</span>}
                      {status === "scheduled" && <span>Scheduled</span>}
                    </td>
                    <td className="suspension-history__actions">
                      {showLift && (
                        <button
                          type="button"
                          disabled={lift.isPending}
                          onClick={() => setSuspensionToLift(s.id)}
                          className="suspension-lift-button"
                        >
                          Lift Suspension
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {lift.isError && (
          <p
            role="alert"
            className="mt-2 text-red-600"
          >
            Could not lift the suspension.
          </p>
        )}
      </section>

      {suspensionToLift !== null && (
        <div
          className="ui-dialog-backdrop ui-dialog-backdrop--subtle"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lift-suspension-title"
        >
          <section className="ui-dialog">
            <h2
              id="lift-suspension-title"
              className="text-lg font-semibold"
            >
              Lift Suspension?
            </h2>
            <p className="suspension-dialog-copy">
              This will end the suspension, allowing the guest to call in again.
            </p>
            <div className="ui-dialog-actions">
              <button
                type="button"
                onClick={() => setSuspensionToLift(null)}
                disabled={lift.isPending}
                className="suspension-dialog-button"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => lift.mutate(suspensionToLift)}
                disabled={lift.isPending}
                className="suspension-dialog-button suspension-dialog-button--primary"
              >
                {lift.isPending ? "Lifting…" : "Lift Suspension"}
              </button>
            </div>
          </section>
        </div>
      )}

      {isApplyConfirmationOpen && (
        <div
          className="ui-dialog-backdrop ui-dialog-backdrop--subtle"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-suspension-title"
        >
          <section className="ui-dialog">
            <h2
              id="apply-suspension-title"
              className="text-lg font-semibold"
            >
              Apply Suspension?
            </h2>
            <p className="suspension-dialog-copy">
              {indefinite
                ? "This will prevent the guest from calling in or staying until the suspension is lifted."
                : "This will prevent the guest from calling in or staying until the selected duration ends."}
            </p>
            <div className="ui-dialog-actions">
              <button
                type="button"
                onClick={() => setIsApplyConfirmationOpen(false)}
                disabled={create.isPending}
                className="suspension-dialog-button"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applySuspension}
                disabled={create.isPending}
                className="suspension-dialog-button suspension-dialog-button--danger"
              >
                {create.isPending ? "Applying…" : "Apply Suspension"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
