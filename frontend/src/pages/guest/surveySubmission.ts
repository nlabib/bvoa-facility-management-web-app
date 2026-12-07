import type { SurveyResponses } from "./surveyValidation";
import { isOtherSurveyGender } from "./surveyQuestions";

export const clearableProfileFields = new Set(["middleNames", "lastName", "preferredName"]);

export function isInactiveDependent(questionId: string, responses: SurveyResponses): boolean {
  switch (questionId) {
    case "genderOther":
      return Boolean(responses.gender?.trim()) && !isOtherSurveyGender(responses.gender);
    case "militaryBranch":
      return Boolean(responses.veteran?.trim()) && responses.veteran !== "Yes";
    case "disabilityAffectsMovement":
      return (
        Boolean(responses.physicalDisability?.trim()) && responses.physicalDisability !== "Yes"
      );
    case "mobilityDisabilityDetails":
      return (
        (Boolean(responses.physicalDisability?.trim()) && responses.physicalDisability !== "Yes") ||
        (Boolean(responses.disabilityAffectsMovement?.trim()) &&
          responses.disabilityAffectsMovement !== "Yes")
      );
    case "marriedGuestName":
      return (
        Boolean(responses.relationshipStatus?.trim()) && responses.relationshipStatus !== "Married"
      );
    case "childrenRelationship":
    case "childrenAreGuests":
      return Boolean(responses.childrenCount?.trim()) && Number(responses.childrenCount) === 0;
    default:
      return false;
  }
}

export function surveyResponsesForSubmission(
  responses: SurveyResponses,
  originalResponses: SurveyResponses,
): SurveyResponses {
  return Object.fromEntries(
    Object.entries(responses).filter(
      ([questionId, value]) =>
        value.trim() !== "" ||
        ((clearableProfileFields.has(questionId) || isInactiveDependent(questionId, responses)) &&
          Boolean(originalResponses[questionId]?.trim())),
    ),
  );
}
