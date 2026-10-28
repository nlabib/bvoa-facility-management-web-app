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
  if (s.returnsOn <= today) return "ended";
  return "scheduled";
}

export default function GuestSuspensionsPanel({ guestId }: { guestId: number }) {
  const queryClient = useQueryClient();

  const { data: suspensions, isPending, isError } = useQuery({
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
  const [startsOn, setStartsOn] = useState("");
  const [notes, setNotes] = useState("");

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["suspensions"] });
  }

  const create = useMutation({
    mutationFn: (input: CreateSuspensionInput) => createSuspension(guestId, input),
    onSuccess: () => {
      invalidate();
      setRuleIndex("");
      setReason("");
      setDays("");
      setStartsOn("");
      setNotes("");
    },
  });

  const lift = useMutation({
    mutationFn: liftSuspension,
    onSuccess: () => invalidate(),
  });

  const activeSuspension = suspensions?.find((s) => s.active);
  const today = todayIsoDate();

  function handleRuleChange(value: string) {
    setRuleIndex(value);
    if (value === "") {
      setReason("");
      setDays("");
    } else {
      const idx = Number(value);
      const rule = rules?.[idx];
      if (rule) {
        setReason(rule.reason);
        setDays(String(rule.durationDays));
      }
    }
  }

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    create.mutate({
      reason: reason.trim(),
      durationDays: Number(days),
      startsOn: startsOn || null,
      notes: notes.trim() || null,
    });
  }

  return (
    <div className="space-y-6">
      {activeSuspension && (
        <div role="status" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-900">
          <p className="font-semibold">
            Suspended until {formatSuspensionDate(activeSuspension.returnsOn)}
          </p>
          <p>
            Reason: {activeSuspension.reason}. The guest may call in or stay again from that date.
          </p>
        </div>
      )}

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Apply suspension</h2>
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="suspension-rule" className="block text-sm font-medium">
                Standard rule
              </label>
              <select
                id="suspension-rule"
                value={ruleIndex}
                onChange={(e) => handleRuleChange(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border px-3"
              >
                <option value="">Custom reason</option>
                {rules?.map((rule, index) => (
                  <option key={index} value={index}>
                    {rule.reason} ({rule.durationDays} days)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="suspension-reason" className="block text-sm font-medium">
                Reason
              </label>
              <input
                id="suspension-reason"
                type="text"
                required
                maxLength={255}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border px-3"
              />
            </div>
            <div>
              <label htmlFor="suspension-days" className="block text-sm font-medium">
                Length (days)
              </label>
              <input
                id="suspension-days"
                type="number"
                required
                min={1}
                max={3650}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border px-3"
              />
            </div>
            <div>
              <label htmlFor="suspension-start" className="block text-sm font-medium">
                Starts on
              </label>
              <input
                id="suspension-start"
                type="date"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border px-3"
              />
              <p className="mt-1 text-xs text-gray-500">Leave blank to start today.</p>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="suspension-notes" className="block text-sm font-medium">
                Notes
              </label>
              <textarea
                id="suspension-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-md border px-3 py-2"
              />
            </div>
          </div>

          <div className="mt-4">
            <button
              type="submit"
              disabled={create.isPending || !reason.trim() || !days.trim()}
              className="rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
            >
              {create.isPending ? "Applying…" : "Apply suspension"}
            </button>
          </div>

          {create.isError && (
            <p role="alert" className="mt-2 text-red-600">Could not apply the suspension.</p>
          )}
          {create.isSuccess && (
            <p role="status" className="mt-2 text-green-600">Suspension applied.</p>
          )}
        </form>
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Suspension history</h2>

        {isPending && <p>Loading suspensions…</p>}
        {isError && <p role="alert" className="text-red-600">Could not load suspensions.</p>}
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
                      {s.notes && (
                        <p className="text-xs text-gray-500">{s.notes}</p>
                      )}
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
                    <td className="py-2">
                      {showLift && (
                        <button
                          type="button"
                          disabled={lift.isPending}
                          onClick={() => {
                            if (window.confirm("Lift this suspension? The guest will be able to call in again.")) {
                              lift.mutate(s.id);
                            }
                          }}
                          className="text-sm text-blue-700 hover:underline disabled:opacity-50"
                        >
                          Lift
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
          <p role="alert" className="mt-2 text-red-600">Could not lift the suspension.</p>
        )}
      </section>
    </div>
  );
}
