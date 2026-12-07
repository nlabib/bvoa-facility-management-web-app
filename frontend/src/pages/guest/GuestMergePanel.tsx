import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";

import { formatGuestSearchName } from "../../api/guestDisplay";
import { getMergeSurveyConflicts, searchGuests, type Guest } from "../../features/guests/guestApi";
import { usePotentialDuplicates } from "../../features/guests/useGuests";
import { MERGED_RECORDS, mergeErrorMessage } from "./guestMerge";
import { surveySections } from "./surveyQuestions";
import "./guest-dialog.css";
import "./guest-profile.css";

interface GuestMergePanelProps {
  guest: Guest;
  isPending: boolean;
  /** Merges this profile into the target; rejects with the server's error. */
  onMerge: (target: Guest, surveyChoices: Record<string, number>) => Promise<void>;
  onMerged: (target: Guest) => void;
}

function describe(guest: Guest) {
  return [`ID ${guest.id}`, guest.dateOfBirth ? `born ${guest.dateOfBirth}` : null]
    .filter(Boolean)
    .join(" · ");
}

function CandidateList({
  candidates,
  isPending,
  onPick,
}: {
  candidates: Guest[];
  isPending: boolean;
  onPick: (guest: Guest) => void;
}) {
  return (
    <ul className="guest-merge__list">
      {candidates.map((candidate) => (
        <li
          key={candidate.id}
          className="guest-merge__candidate"
        >
          <span>
            {formatGuestSearchName(candidate)}
            <span className="guest-merge__meta"> · {describe(candidate)}</span>
          </span>
          <button
            type="button"
            onClick={() => onPick(candidate)}
            disabled={isPending}
            className="guest-merge__button"
          >
            Merge into this profile
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function GuestMergePanel({
  guest,
  isPending,
  onMerge,
  onMerged,
}: GuestMergePanelProps) {
  const potentialDuplicates = usePotentialDuplicates(guest.id);
  const [term, setTerm] = useState("");
  const [target, setTarget] = useState<Guest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [surveyChoices, setSurveyChoices] = useState<Record<string, number>>({});
  const conflicts = useQuery({
    queryKey: ["guests", guest.id, "merge-survey-conflicts", target?.id],
    queryFn: () => getMergeSurveyConflicts(guest.id, target!.id),
    enabled: target !== null,
    retry: false,
  });
  const trimmed = term.trim();
  const search = useQuery({
    queryKey: ["guests", "merge-search", trimmed],
    queryFn: () => searchGuests(trimmed),
    enabled: trimmed.length >= 2,
  });
  const searchResults = (search.data ?? []).filter((candidate) => candidate.id !== guest.id);

  const pick = (candidate: Guest) => {
    setError(null);
    setSurveyChoices({});
    setTarget(candidate);
  };

  const confirm = async () => {
    if (!target) return;
    setError(null);
    try {
      await onMerge(target, surveyChoices);
      setTarget(null);
      onMerged(target);
    } catch (mergeError) {
      setError(mergeErrorMessage(mergeError));
    }
  };

  return (
    <div className="ui-panel">
      <h2 className="guest-merge__title">Potential duplicate profiles</h2>
      <p className="guest-merge__description">
        Matches use first name, last name, and date of birth when recorded.
      </p>
      {potentialDuplicates.data?.length ? (
        <CandidateList
          candidates={potentialDuplicates.data}
          isPending={isPending}
          onPick={pick}
        />
      ) : (
        <p className="text-gray-500">No potential duplicates found.</p>
      )}

      <h3 className="guest-merge__subtitle">Merge with another profile</h3>
      <label className="guest-merge__search">
        <span className="guest-merge__description">Search by any part of the guest's name</span>
        <input
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Guest name"
          className="guest-merge__input"
        />
      </label>
      {trimmed.length >= 2 &&
        (search.isPending ? (
          <p className="text-gray-500">Searching…</p>
        ) : search.isError ? (
          <p className="guest-dialog__error">Guests could not be searched.</p>
        ) : searchResults.length ? (
          <CandidateList
            candidates={searchResults}
            isPending={isPending}
            onPick={pick}
          />
        ) : (
          <p className="text-gray-500">No other guests match “{trimmed}”.</p>
        ))}

      {target && (
        <div className="guest-dialog-overlay">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="merge-guest-title"
            aria-describedby="merge-guest-description"
            className="guest-dialog guest-dialog--wide guest-merge__dialog"
          >
            <div className="guest-dialog__header">
              <h2
                id="merge-guest-title"
                className="guest-dialog__title"
              >
                Merge guest profiles
              </h2>
              <button
                type="button"
                onClick={() => setTarget(null)}
                disabled={isPending}
                aria-label="Close"
                className="guest-dialog__close"
              >
                <X size={20} />
              </button>
            </div>
            {conflicts.isPending && <p>Checking surveys…</p>}
            {conflicts.isError && (
              <p role="alert" className="guest-dialog__error">
                Survey conflicts could not be reviewed. Check survey review access and whether legacy surveys have been assigned to a facility.
              </p>
            )}
            {conflicts.data?.map((conflict) => (
              <fieldset key={conflict.facilityId} className="guest-merge__survey">
                <legend>Choose the survey to keep for {conflict.facilityName}</legend>
                <p>The other survey will be permanently removed.</p>
                {([["source", guest], ["target", target]] as const).map(([side, profile]) => {
                  const survey = conflict[side];
                  return (
                    <div key={survey.id} className="guest-merge__survey-option">
                      <label>
                        <input
                          type="radio"
                          name={`survey-${conflict.facilityId}`}
                          checked={surveyChoices[conflict.facilityId] === survey.id}
                          onChange={() => setSurveyChoices((previous) => ({ ...previous, [conflict.facilityId]: survey.id }))}
                        />{" "}
                        {formatGuestSearchName(profile)} (ID {profile.id})
                      </label>
                      <details>
                        <summary>Review responses</summary>
                        <dl>
                          {surveySections.flatMap((section) => section.questions)
                            .filter((question) => survey.responses[question.id] != null && survey.responses[question.id] !== "")
                            .map((question) => (
                              <div key={question.id}>
                                <dt>{question.label}</dt>
                                <dd>{Array.isArray(survey.responses[question.id]) ? (survey.responses[question.id] as unknown[]).join(", ") : String(survey.responses[question.id])}</dd>
                              </div>
                            ))}
                        </dl>
                      </details>
                    </div>
                  );
                })}
              </fieldset>
            ))}
            <div
              id="merge-guest-description"
              className="guest-dialog__copy"
            >
              <p>
                Merge <strong>{formatGuestSearchName(guest)}</strong> ({describe(guest)}) into{" "}
                <strong>{formatGuestSearchName(target)}</strong> ({describe(target)})?
              </p>
              <p className="guest-merge__dialog-note">
                Their {MERGED_RECORDS} move to {formatGuestSearchName(target)}, and this profile is
                retired. This can't be undone.
              </p>
            </div>
            {error && (
              <p
                role="alert"
                className="guest-dialog__error"
              >
                {error}
              </p>
            )}
            <div className="guest-dialog__actions">
              <button
                type="button"
                onClick={() => setTarget(null)}
                disabled={isPending}
                className="guest-dialog__button"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={isPending || conflicts.isFetching || !conflicts.isSuccess || conflicts.data.some((conflict) => !surveyChoices[conflict.facilityId])}
                className="guest-dialog__button guest-dialog__button--danger"
              >
                {isPending ? "Merging..." : "Merge profiles"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
