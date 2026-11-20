
import { surveySections } from "./surveyQuestions";

export type SurveyResponses = Record<string, string>;

export function validateSurvey(
  responses: SurveyResponses
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const section of surveySections) {
    for (const question of section.questions) {
      const value = responses[question.id]?.trim();

      // Unanswered questions are optional.
      if (!value) {
        continue;
      }

      if (question.type === "number") {
        const number = Number(value);

        if (!Number.isFinite(number) || !Number.isInteger(number)) {
          errors[question.id] = "Please enter a valid whole number.";
          continue;
        }

        if (question.min !== undefined && number < question.min) {
          errors[question.id] =
            `Value must be at least ${question.min}.`;
          continue;
        }

        if (question.max !== undefined && number > question.max) {
          errors[question.id] =
            `Value must not exceed ${question.max}.`;
          continue;
        }
      }

      if (
        question.type === "select" &&
        !question.options?.includes(value)
      ) {
        errors[question.id] = "Please select a valid option.";
      }

      if (question.type === "checkboxes") {
        const choices = value.split("|");
        if (choices.some((choice) => !question.options?.includes(choice))) {
          errors[question.id] = "Please select only the listed options.";
        }
      }
    }
  }

  return errors;
}
