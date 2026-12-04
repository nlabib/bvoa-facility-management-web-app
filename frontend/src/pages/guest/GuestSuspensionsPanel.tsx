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

function todayIsoDate(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function getStatus(s: Suspension, today: string): "active" | "lifted" | "ended" | "scheduled" {
  if (s.active) return "active";
  if (s.liftedAt) return "lifted";
  if (s.returnsOn !== null && s.returnsOn <= today) return "ended";
  return "scheduled";
}

export default function GuestSuspensionsPanel({ guestId }: { guestId: number }) {
  const queryClient = useQueryClient();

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
  const today = todayIsoDate();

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
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-900"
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

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Apply Suspension</h2>
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="suspension-rule"
                className="block text-sm font-medium"
              >
                Standard rule
              </label>
              <select
                id="suspension-rule"
                value={ruleIndex}
                onChange={(e) => handleRuleChange(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border px-3"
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
                className="block text-sm font-medium"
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
                className="mt-1 h-10 w-full rounded-md border px-3"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium">Length</label>
              <div className="mt-1 grid grid-cols-3 gap-2">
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
                      className="mt-1 h-10 w-full rounded-md border px-3"
                    />
                  </label>
                ))}
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm">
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
                className="block text-sm font-medium"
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
                className="mt-1 h-10 w-full rounded-md border px-3"
              />
              <p className="mt-1 text-xs text-gray-500">Leave blank to start today.</p>
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor="suspension-notes"
                className="block text-sm font-medium"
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
                className="mt-1 w-full rounded-md border px-3 py-2"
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
              className="rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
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

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Suspension History</h2>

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
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="pb-2 font-medium">Reason</th>
                <th className="pb-2 font-medium">From</th>
                <th className="pb-2 font-medium">Until</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {suspensions.map((s) => {
                const status = getStatus(s, today);
                const showLift = !s.liftedAt && (status === "active" || status === "scheduled");
                return (
                  <tr key={s.id}>
                    <td className="py-2 pr-2">
                      <span>{s.reason}</span>
                      {s.notes && <p className="text-xs text-gray-500">{s.notes}</p>}
                    </td>
                    <td className="py-2 pr-2">{formatSuspensionDate(s.startsOn)}</td>
                    <td className="py-2 pr-2">{formatSuspensionDate(s.returnsOn)}</td>
                    <td className="py-2 pr-2">
                      {status === "active" && (
                        <span className="font-medium text-red-700">Active</span>
                      )}
                      {status === "lifted" && s.liftedAt && (
                        <span>
                          Lifted {formatSuspensionDate(s.liftedAt.slice(0, 10))} by {s.liftedBy}
                        </span>
                      )}
                      {status === "ended" && <span>Ended</span>}
                      {status === "scheduled" && <span>Scheduled</span>}
                    </td>
                    <td className="py-2 text-right">
                      {showLift && (
                        <button
                          type="button"
                          disabled={lift.isPending}
                          onClick={() => setSuspensionToLift(s.id)}
                          className="inline-flex min-h-10 items-center rounded-md border border-blue-700 bg-blue-700 px-3 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lift-suspension-title"
        >
          <section className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h2
              id="lift-suspension-title"
              className="text-lg font-semibold"
            >
              Lift Suspension?
            </h2>
            <p className="mt-3 text-sm text-gray-700">
              This will end the suspension, allowing the guest to call in again.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setSuspensionToLift(null)}
                disabled={lift.isPending}
                className="min-h-10 rounded border border-gray-300 px-3 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => lift.mutate(suspensionToLift)}
                disabled={lift.isPending}
                className="min-h-10 rounded bg-blue-700 px-3 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {lift.isPending ? "Lifting…" : "Lift Suspension"}
              </button>
            </div>
          </section>
        </div>
      )}

      {isApplyConfirmationOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-suspension-title"
        >
          <section className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h2
              id="apply-suspension-title"
              className="text-lg font-semibold"
            >
              Apply Suspension?
            </h2>
            <p className="mt-3 text-sm text-gray-700">
              {indefinite
                ? "This will prevent the guest from calling in or staying until the suspension is lifted."
                : "This will prevent the guest from calling in or staying until the selected duration ends."}
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsApplyConfirmationOpen(false)}
                disabled={create.isPending}
                className="min-h-10 rounded border border-gray-300 px-3 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applySuspension}
                disabled={create.isPending}
                className="min-h-10 rounded bg-red-700 px-3 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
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
