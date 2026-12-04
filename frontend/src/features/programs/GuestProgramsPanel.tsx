import { useState } from "react";
import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAdminAccess } from "../../api/adminAccessApi";
import {
  endProgramParticipation,
  listGuestProgramOptions,
  listGuestProgramParticipations,
  recordProgramParticipation,
  type ProgramParticipation,
} from "./programApi";
import { currentServiceDate } from "../guest-list/workflow";

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? fallback;
  }
  return fallback;
}

export default function GuestProgramsPanel({ guestId }: { guestId: number }) {
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [membershipToEnd, setMembershipToEnd] = useState<ProgramParticipation | null>(null);
  const queryClient = useQueryClient();
  const queryKey = ["guest-program-participations", guestId];
  const access = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });
  const participations = useQuery({
    queryKey,
    queryFn: () => listGuestProgramParticipations(guestId),
  });
  const options = useQuery({
    queryKey: ["guest-program-options"],
    queryFn: listGuestProgramOptions,
  });
  const refreshMemberships = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      queryClient.invalidateQueries({ queryKey: ["partner-programs"] }),
      queryClient.invalidateQueries({ queryKey: ["guest-program-options"] }),
    ]);
  };
  const addMembership = useMutation({
    mutationFn: () =>
      recordProgramParticipation(Number(selectedProgramId), guestId, currentServiceDate()),
    onSuccess: async () => {
      setSelectedProgramId("");
      await refreshMemberships();
    },
  });
  const endMembership = useMutation({
    mutationFn: (participationId: number) =>
      endProgramParticipation(participationId, currentServiceDate()),
    onSuccess: async () => {
      setMembershipToEnd(null);
      await refreshMemberships();
    },
  });

  const activeProgramIds = new Set(
    (participations.data ?? [])
      .filter((item) => item.endedOn === null)
      .map((item) => item.programId),
  );
  const byProgram = new Map<number, ProgramParticipation[]>();
  for (const item of participations.data ?? []) {
    const records = byProgram.get(item.programId) ?? [];
    records.push(item);
    byProgram.set(item.programId, records);
  }
  const visibleParticipations = [...byProgram.values()].flatMap((records) => {
    const current = records
      .filter((item) => item.active || item.endedOn === null)
      .sort((a, b) => b.startedOn.localeCompare(a.startedOn) || b.id - a.id)[0];
    const previous = records
      .filter((item) => item.id !== current?.id && item.endedOn !== null && !item.active)
      .sort(
        (a, b) =>
          b.endedOn!.localeCompare(a.endedOn!) ||
          b.startedOn.localeCompare(a.startedOn) ||
          b.id - a.id,
      )[0];
    return [current, previous].filter((item): item is ProgramParticipation => item !== undefined);
  });
  const availablePrograms = (options.data ?? []).filter(
    (program) =>
      !activeProgramIds.has(program.id) && program.enrolledParticipants < program.allocatedBins,
  );
  const canManageMemberships = access.data?.canManageProgramParticipation === true;
  const mutationError = addMembership.error ?? endMembership.error;

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6">
      <h2 className="mb-4 text-lg font-semibold text-gray-900">Programs</h2>

      {participations.isPending && (
        <p className="text-sm text-gray-500">Loading program memberships…</p>
      )}
      {participations.isError && (
        <p
          role="alert"
          className="text-sm text-red-600"
        >
          {getErrorMessage(
            participations.error,
            "Could not load this guest’s program memberships.",
          )}
        </p>
      )}
      {participations.isSuccess && participations.data.length === 0 && (
        <p className="text-sm text-gray-600">This guest has no program memberships.</p>
      )}
      {participations.isSuccess && participations.data.length > 0 && (
        <ul className="divide-y divide-gray-200">
          {visibleParticipations.map((participation) => (
            <li
              key={participation.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div>
                <p className="font-medium text-gray-900">{participation.programName}</p>
                <p className="text-sm text-gray-600">
                  {participation.startedOn} – {participation.endedOn ?? "Ongoing"}
                  {participation.active
                    ? " · Active"
                    : participation.endedOn
                      ? " · Ended"
                      : " · Not started"}
                </p>
              </div>
              {canManageMemberships && participation.active && participation.endedOn === null && (
                <button
                  type="button"
                  disabled={endMembership.isPending}
                  onClick={() => {
                    endMembership.reset();
                    setMembershipToEnd(participation);
                  }}
                  className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  End membership
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canManageMemberships && (
        <form
          className="mt-5 flex flex-wrap items-end gap-3 border-t border-gray-200 pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (selectedProgramId) addMembership.mutate();
          }}
        >
          <label className="min-w-56 flex-1 text-sm font-medium text-gray-700">
            Add to program
            <select
              value={selectedProgramId}
              onChange={(event) => setSelectedProgramId(event.target.value)}
              disabled={options.isPending || options.isError || availablePrograms.length === 0}
              className="mt-1 h-10 w-full rounded-md border bg-white px-3 font-normal disabled:bg-gray-100"
            >
              <option value="">Select a program</option>
              {availablePrograms.map((program) => (
                <option
                  key={program.id}
                  value={program.id}
                >
                  {program.displayName}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={!selectedProgramId || addMembership.isPending}
            className="h-10 rounded-md bg-blue-600 px-4 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {addMembership.isPending ? "Adding…" : "Add guest"}
          </button>
        </form>
      )}
      {options.isError && canManageMemberships && (
        <p
          role="alert"
          className="mt-3 text-sm text-red-600"
        >
          {getErrorMessage(options.error, "Could not load available programs.")}
        </p>
      )}
      {canManageMemberships && options.isSuccess && availablePrograms.length === 0 && (
        <p className="mt-3 text-sm text-gray-500">
          There are no programs with an available allocated bin. Allocate more bins to a program
          before enrolling another guest.
        </p>
      )}
      {mutationError && (
        <p
          role="alert"
          className="mt-3 text-sm text-red-600"
        >
          {getErrorMessage(mutationError, "Could not update this program membership.")}
        </p>
      )}
      {membershipToEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="end-program-membership-title"
            className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
          >
            <h2
              id="end-program-membership-title"
              className="text-xl font-semibold"
            >
              End {membershipToEnd.programName} membership?
            </h2>
            <p className="mt-3 text-sm text-gray-600">
              The guest will no longer be an active participant in this program or eligible for its
              reserved resources.
            </p>
            {endMembership.isError && (
              <p
                role="alert"
                className="mt-3 text-sm text-red-600"
              >
                {getErrorMessage(endMembership.error, "Could not end this program membership.")}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={endMembership.isPending}
                onClick={() => setMembershipToEnd(null)}
                className="rounded-md border px-4 py-2 text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={endMembership.isPending}
                onClick={() => endMembership.mutate(membershipToEnd.id)}
                className="rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
              >
                {endMembership.isPending ? "Ending…" : "End membership"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
