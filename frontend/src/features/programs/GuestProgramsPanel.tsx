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
import "./guest-programs.css";
import { formatDate } from "../../lib/dates";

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
    <section className="ui-panel">
      <h2 className="guest-programs-title">Programs</h2>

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
        <ul className="guest-programs-list">
          {visibleParticipations.map((participation) => (
            <li
              key={participation.id}
              className="guest-programs-list__item"
            >
              <div>
                <p className="font-medium text-gray-900">{participation.programName}</p>
                <p className="text-sm text-gray-600">
                  {formatDate(participation.startedOn)} –{" "}
                  {formatDate(participation.endedOn, "Ongoing")}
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
                  className="guest-programs-end"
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
          className="guest-programs-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (selectedProgramId) addMembership.mutate();
          }}
        >
          <label>
            Add to program
            <select
              value={selectedProgramId}
              onChange={(event) => setSelectedProgramId(event.target.value)}
              disabled={options.isPending || options.isError || availablePrograms.length === 0}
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
            className="guest-programs-add"
          >
            {addMembership.isPending ? "Adding…" : "Add guest"}
          </button>
        </form>
      )}
      {options.isError && canManageMemberships && (
        <p
          role="alert"
          className="ui-feedback-error"
        >
          {getErrorMessage(options.error, "Could not load available programs.")}
        </p>
      )}
      {canManageMemberships && options.isSuccess && availablePrograms.length === 0 && (
        <p className="guest-programs-hint">
          There are no programs with an available allocated bin. Allocate more bins to a program
          before enrolling another guest.
        </p>
      )}
      {mutationError && (
        <p
          role="alert"
          className="ui-feedback-error"
        >
          {getErrorMessage(mutationError, "Could not update this program membership.")}
        </p>
      )}
      {membershipToEnd && (
        <div className="ui-dialog-backdrop">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="end-program-membership-title"
            className="ui-dialog"
          >
            <h2
              id="end-program-membership-title"
              className="ui-dialog-title"
            >
              End {membershipToEnd.programName} membership?
            </h2>
            <p className="ui-dialog-copy">
              The guest will no longer be an active participant in this program or eligible for its
              reserved resources.
            </p>
            {endMembership.isError && (
              <p
                role="alert"
                className="ui-feedback-error"
              >
                {getErrorMessage(endMembership.error, "Could not end this program membership.")}
              </p>
            )}
            <div className="ui-dialog-actions--spaced">
              <button
                type="button"
                disabled={endMembership.isPending}
                onClick={() => setMembershipToEnd(null)}
                className="ui-button-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={endMembership.isPending}
                onClick={() => endMembership.mutate(membershipToEnd.id)}
                className="ui-button-danger"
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
