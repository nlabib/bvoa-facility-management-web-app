
import { useEffect, useState, type FormEvent } from "react";
import {
  getSurveyPermissions,
  getIntakeSurvey,
  submitIntakeSurvey,
  type SurveyPermissions,
} from "../../api/surveyApi";
import { surveySections } from "./surveyQuestions";
import {
  validateSurvey,
  type SurveyResponses,
} from "./surveyValidation";

type Props = {
  guestId: number;
};

export default function GuestSurveyPanel({ guestId }: Props) {
  const [responses, setResponses] = useState<SurveyResponses>({});
  const [originalResponses, setOriginalResponses] =
    useState<SurveyResponses>({});
  const [permissions, setPermissions] =
    useState<SurveyPermissions | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);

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
            for (const [key, value] of Object.entries(
              survey.responses
            )) {
              if (
                typeof value === "string" ||
                typeof value === "number"
              ) {
                savedResponses[key] = String(value);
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
    }));

    setErrors((previous) => ({
      ...previous,
      [questionId]: "",
    }));

    setMessage("");
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!permissions?.canAdminister || saving) return;

    setMessage("");

    const changedResponses: SurveyResponses = {};

    for (const section of surveySections) {
      for (const question of section.questions) {
        const value = responses[question.id]?.trim() ?? "";
        const original =
          originalResponses[question.id]?.trim() ?? "";

        if (value && value !== original) {
          changedResponses[question.id] = value;
        }
      }
    }

    const validationErrors = validateSurvey(changedResponses);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setMessage("Please correct the highlighted fields.");
      return;
    }

    if (Object.keys(changedResponses).length === 0) {
      setMessage("Please provide at least one new or updated response.");
      return;
    }

    for (const section of surveySections) {
      for (const question of section.questions) {
        if (
          originalResponses[question.id]?.trim() &&
          !responses[question.id]?.trim()
        ) {
          setMessage(
            "Existing answers cannot be cleared. Please restore the answer before saving."
          );
          return;
        }
      }
    }

    setSaving(true);

    try {
      await submitIntakeSurvey(guestId, changedResponses);

      if (permissions.canRead) {
        const updatedResponses = {
          ...originalResponses,
          ...changedResponses,
        };

        setResponses(updatedResponses);
        setOriginalResponses(updatedResponses);
      } else {
        setResponses({});
        setOriginalResponses({});
      }

      setMessage("Survey responses saved successfully.");
    } catch {
      setMessage(
        "Unable to save survey responses. Check your access and try again."
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

  if (loading) {
    return <p role="status">Loading survey...</p>;
  }

  if (loadError) {
    return (
      <p role="alert" className="text-red-600">
        Unable to load survey information. Please try again.
      </p>
    );
  }

  if (!permissions?.canAdminister && !permissions?.canRead) {
    return (
      <div className="guest-profile-panel">
        <h2 className="guest-profile-panel__title">
          Guest Intake Survey
        </h2>

        <p>You do not have permission to access this survey.</p>
      </div>
    );
  }

  return (
    <div className="guest-profile-panel">
      <h2 className="guest-profile-panel__title">
        Guest Intake Survey
      </h2>

      <p className="mb-4 text-sm text-gray-600">
        Record the guest's survey responses below.
        Questions may be left unanswered.
      </p>

      {!permissions.canRead && (
        <p className="mb-4 text-sm text-gray-600">
          You may enter responses, but you do not have
          permission to review previously submitted answers.
          Submitted answers may update existing responses.
        </p>
      )}

      {!permissions.canAdminister && (
        <p className="mb-4 text-sm text-gray-600">
          You have read-only access to this survey.
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate>
        {surveySections.map((section) => (
          <fieldset
            key={section.title}
            disabled={!permissions.canAdminister || saving}
            className="mb-6 rounded-lg border border-gray-200 p-4"
          >
            <legend className="px-2 font-semibold text-gray-900">
              {section.title}
            </legend>

            <div className="grid gap-4">
              {section.questions.map((question) => (
                <div key={question.id}>
                  <label
                    htmlFor={question.id}
                    className="mb-1 block text-sm font-medium text-gray-900"
                  >
                    {question.label}
                  </label>

                  {question.type === "select" ? (
                    <select
                      id={question.id}
                      className={inputClass}
                      value={responses[question.id] ?? ""}
                      onChange={(event) =>
                        handleChange(
                          question.id,
                          event.target.value
                        )
                      }
                      aria-invalid={Boolean(errors[question.id])}
                      aria-describedby={
                        errors[question.id]
                          ? `${question.id}-error`
                          : undefined
                      }
                    >
                      <option value="">Select an answer</option>

                      {question.options?.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : question.type === "textarea" ? (
                    <textarea
                      id={question.id}
                      className={inputClass}
                      rows={3}
                      value={responses[question.id] ?? ""}
                      onChange={(event) =>
                        handleChange(
                          question.id,
                          event.target.value
                        )
                      }
                      aria-invalid={Boolean(errors[question.id])}
                      aria-describedby={
                        errors[question.id]
                          ? `${question.id}-error`
                          : undefined
                      }
                    />
                  ) : (
                    <input
                      id={question.id}
                      type="text"
                      inputMode={
                        question.type === "number"
                          ? "numeric"
                          : undefined
                      }
                      className={inputClass}
                      value={responses[question.id] ?? ""}
                      onChange={(event) =>
                        handleChange(
                          question.id,
                          event.target.value
                        )
                      }
                      aria-invalid={Boolean(errors[question.id])}
                      aria-describedby={
                        errors[question.id]
                          ? `${question.id}-error`
                          : undefined
                      }
                    />
                  )}

                  {errors[question.id] && (
                    <p
                      id={`${question.id}-error`}
                      className="mt-1 text-sm text-red-600"
                    >
                      {errors[question.id]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </fieldset>
        ))}

        {message && (
          <p role="status" className="mb-4 text-sm font-medium">
            {message}
          </p>
        )}

        {permissions.canAdminister && (
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Survey"}
          </button>
        )}
      </form>
    </div>
  );
}
