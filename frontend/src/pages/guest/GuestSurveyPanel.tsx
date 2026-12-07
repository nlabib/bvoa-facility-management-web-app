import { useEffect, useState, type SubmitEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getSurveyPermissions,
  getIntakeSurvey,
  INTAKE_SURVEY_STATUS_QUERY_KEY,
  submitIntakeSurvey,
  type SurveyPermissions,
} from "../../api/surveyApi";
import { isOtherSurveyGender, otherSurveyGender, surveySections } from "./surveyQuestions";
import { validateSurvey, type SurveyResponses } from "./surveyValidation";
import {
  clearableProfileFields,
  isInactiveDependent,
  surveyResponsesForSubmission,
} from "./surveySubmission";
import "./guest-dialog.css";
import "./guest-survey.css";

type Props = {
  guestId: number;
  /** Called after responses are saved, for example to close a dialog. */
  onSaved?: () => void;
};

export default function GuestSurveyPanel({ guestId, onSaved }: Props) {
  const queryClient = useQueryClient();
  const [responses, setResponses] = useState<SurveyResponses>({});
  const [originalResponses, setOriginalResponses] = useState<SurveyResponses>({});
  const [permissions, setPermissions] = useState<SurveyPermissions | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [updateProfile, setUpdateProfile] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadSurvey() {
      setLoading(true);
      setLoadError(false);

      try {
        const access = await getSurveyPermissions();

        if (cancelled) return;

        const savedResponses: SurveyResponses = {};

        if (access.canRead) {
          const survey = await getIntakeSurvey(guestId);

          if (survey) {
            for (const [key, value] of Object.entries(survey.responses)) {
              if (typeof value === "string" || typeof value === "number") {
                const answer = String(value);
                savedResponses[key] =
                  key === "gender" && isOtherSurveyGender(answer) ? otherSurveyGender : answer;
              }
            }
          }
        }

        if (cancelled) return;

        setPermissions(access);
        setResponses(savedResponses);
        setOriginalResponses(savedResponses);
      } catch {
        if (!cancelled) {
          setLoadError(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadSurvey();

    return () => {
      cancelled = true;
    };
  }, [guestId]);

  function handleChange(questionId: string, value: string) {
    setResponses((previous) => ({
      ...previous,
      [questionId]: value,
      ...(questionId === "gender" && !isOtherSurveyGender(value) ? { genderOther: "" } : {}),
      ...(questionId === "veteran" && value !== "Yes" ? { militaryBranch: "" } : {}),
      ...(questionId === "physicalDisability" && value !== "Yes"
        ? { disabilityAffectsMovement: "", mobilityDisabilityDetails: "" }
        : {}),
      ...(questionId === "disabilityAffectsMovement" && value !== "Yes"
        ? { mobilityDisabilityDetails: "" }
        : {}),
      ...(questionId === "relationshipStatus" && value !== "Married"
        ? { marriedGuestName: "" }
        : {}),
      ...(questionId === "childrenCount" && (!Number.isFinite(Number(value)) || Number(value) <= 0)
        ? { childrenRelationship: "", childrenAreGuests: "" }
        : {}),
    }));

    setErrors((previous) => ({
      ...previous,
      [questionId]: "",
    }));

    setMessage("");
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!permissions?.canAdminister || saving) return;

    setUpdateProfile(null);
    setConfirming(true);
  }

  async function finishSurvey() {
    if (!permissions?.canAdminister || saving || updateProfile === null) return;

    setMessage("");

    // Submit the completed response set. The database merges it with answers
    // that an administering staff member is not allowed to read.
    const changedResponses = surveyResponsesForSubmission(responses, originalResponses);

    const validationErrors = validateSurvey(changedResponses);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setMessage("Please correct the highlighted fields.");
      setConfirming(false);
      return;
    }

    if (Object.keys(changedResponses).length === 0) {
      setMessage("Please provide at least one new or updated response.");
      setConfirming(false);
      return;
    }

    for (const section of surveySections) {
      for (const question of section.questions) {
        if (
          !clearableProfileFields.has(question.id) &&
          !isInactiveDependent(question.id, responses) &&
          originalResponses[question.id]?.trim() &&
          !responses[question.id]?.trim()
        ) {
          setMessage(
            "Existing answers cannot be cleared. Please restore the answer before saving.",
          );
          setConfirming(false);
          return;
        }
      }
    }

    setSaving(true);

    try {
      await submitIntakeSurvey(guestId, changedResponses, updateProfile);

      if (updateProfile) {
        await queryClient.refetchQueries({ queryKey: ["guests", guestId] });
      }

      if (permissions.canRead) {
        const updatedResponses = {
          ...originalResponses,
          ...changedResponses,
          ...(changedResponses.physicalDisability && changedResponses.physicalDisability !== "Yes"
            ? { disabilityAffectsMovement: "No" }
            : {}),
        };

        setResponses(updatedResponses);
        setOriginalResponses(updatedResponses);
      } else {
        setResponses({});
        setOriginalResponses({});
      }

      setMessage("Survey responses saved successfully.");
      setConfirming(false);
      void queryClient.invalidateQueries({ queryKey: INTAKE_SURVEY_STATUS_QUERY_KEY });
      onSaved?.();
    } catch {
      setMessage("Unable to save survey responses. Check your access and try again.");
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  }

  const inputClass = "guest-survey__input";

  if (loading) {
    return <p role="status">Loading survey...</p>;
  }

  if (loadError) {
    return (
      <p
        role="alert"
        className="text-red-600"
      >
        Unable to load survey information. Please try again.
      </p>
    );
  }

  if (!permissions?.canAdminister && !permissions?.canRead) {
    return (
      <div className="guest-profile-panel">
        <h2 className="guest-profile-panel__title">Guest Intake Survey</h2>

        <p>You do not have permission to access this survey.</p>
      </div>
    );
  }

  return (
    <div className="guest-profile-panel">
      <h2 className="guest-profile-panel__title">Guest Intake Survey</h2>

      <p className="guest-survey__description">
        Record the guest's survey responses below. Questions may be left unanswered.
      </p>

      {!permissions.canRead && (
        <p className="guest-survey__description">
          You may enter responses, but you do not have permission to review previously submitted
          answers. Submitted answers may update existing responses.
        </p>
      )}

      {!permissions.canAdminister && (
        <p className="guest-survey__description">You have read-only access to this survey.</p>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
      >
        {surveySections.map((section) => (
          <fieldset
            key={section.title}
            disabled={!permissions.canAdminister || saving}
            className="guest-survey__section"
          >
            <legend>{section.title}</legend>

            <div className="guest-survey__questions">
              {section.questions.map((question) => {
                if (
                  (question.id === "genderOther" && !isOtherSurveyGender(responses.gender)) ||
                  (question.id === "militaryBranch" && responses.veteran !== "Yes") ||
                  (question.id === "disabilityAffectsMovement" &&
                    responses.physicalDisability !== "Yes") ||
                  (question.id === "mobilityDisabilityDetails" &&
                    responses.disabilityAffectsMovement !== "Yes") ||
                  (question.id === "marriedGuestName" &&
                    responses.relationshipStatus !== "Married") ||
                  ((question.id === "childrenAreGuests" ||
                    question.id === "childrenRelationship") &&
                    Number(responses.childrenCount ?? 0) <= 0)
                ) {
                  return null;
                }

                return (
                  <div key={question.id}>
                    <label
                      htmlFor={question.id}
                      className="guest-survey__label"
                    >
                      {question.label}
                    </label>

                    {question.type === "select" ? (
                      <select
                        id={question.id}
                        className={inputClass}
                        value={responses[question.id] ?? ""}
                        onChange={(event) => handleChange(question.id, event.target.value)}
                        aria-invalid={Boolean(errors[question.id])}
                        aria-describedby={errors[question.id] ? `${question.id}-error` : undefined}
                      >
                        <option value="">Select an answer</option>

                        {question.options?.map((option) => (
                          <option
                            key={option}
                            value={option}
                          >
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : question.type === "checkboxes" ? (
                      <div
                        className="guest-survey__options"
                        role="group"
                        aria-label={question.label}
                      >
                        {question.options?.map((option) => {
                          const selected = (responses[question.id] ?? "")
                            .split("|")
                            .filter(Boolean);
                          return (
                            <label
                              key={option}
                              className="guest-survey__option"
                            >
                              <input
                                type="checkbox"
                                checked={selected.includes(option)}
                                onChange={(event) => {
                                  const next = event.target.checked
                                    ? [...selected, option]
                                    : selected.filter((item) => item !== option);
                                  handleChange(question.id, next.join("|"));
                                }}
                              />
                              {option}
                            </label>
                          );
                        })}
                      </div>
                    ) : question.type === "textarea" ? (
                      <textarea
                        id={question.id}
                        className={inputClass}
                        rows={3}
                        value={responses[question.id] ?? ""}
                        onChange={(event) => handleChange(question.id, event.target.value)}
                        aria-invalid={Boolean(errors[question.id])}
                        aria-describedby={errors[question.id] ? `${question.id}-error` : undefined}
                      />
                    ) : (
                      <input
                        id={question.id}
                        type={
                          question.type === "date"
                            ? "date"
                            : question.type === "number"
                              ? "number"
                              : "text"
                        }
                        inputMode={question.type === "number" ? "numeric" : undefined}
                        min={question.type === "number" ? question.min : undefined}
                        max={question.type === "number" ? question.max : undefined}
                        className={inputClass}
                        value={responses[question.id] ?? ""}
                        onChange={(event) => handleChange(question.id, event.target.value)}
                        aria-invalid={Boolean(errors[question.id])}
                        aria-describedby={errors[question.id] ? `${question.id}-error` : undefined}
                      />
                    )}

                    {errors[question.id] && (
                      <p
                        id={`${question.id}-error`}
                        className="guest-survey__error"
                      >
                        {errors[question.id]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}

        {message && (
          <p
            role="status"
            className="guest-survey__message"
          >
            {message}
          </p>
        )}

        {permissions.canAdminister && (
          <button
            type="submit"
            disabled={saving}
            className="guest-survey__submit"
          >
            {saving ? "Saving..." : "Finish Survey"}
          </button>
        )}
      </form>

      {confirming && (
        <div
          className="guest-dialog-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="finish-survey-title"
        >
          <div className="guest-dialog guest-survey__confirmation">
            <h3
              id="finish-survey-title"
              className="guest-dialog__title"
            >
              Finish intake survey?
            </h3>
            <p className="guest-survey__confirmation-copy">
              Are the answers ready to save? Submitted answers are confidential and only staff with
              survey-review access can view them later.
            </p>
            <p className="guest-survey__confirmation-question">
              Update the guest profile with name, date of birth, gender, and movement-impacting
              disability information?
            </p>
            <div className="guest-survey__confirmation-options">
              <button
                type="button"
                onClick={() => setUpdateProfile(true)}
                className={`guest-dialog__button${updateProfile === true ? " guest-dialog__button--primary" : ""}`}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setUpdateProfile(false)}
                className={`guest-dialog__button${updateProfile === false ? " guest-dialog__button--primary" : ""}`}
              >
                No
              </button>
            </div>
            <div className="guest-dialog__actions">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={saving}
                className="guest-dialog__button"
              >
                Continue editing
              </button>
              <button
                type="button"
                onClick={finishSurvey}
                disabled={saving || updateProfile === null}
                className="guest-dialog__button guest-dialog__button--primary"
              >
                {saving ? "Saving..." : "Confirm and finish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
