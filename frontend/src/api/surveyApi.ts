import { rpc } from "../services/rpc";

export type IntakeSurvey = {
  id: number;
  guestId: number;
  responses: Record<string, unknown>;
  submittedAt: string;
  updatedAt: string;
};

export type IntakeSurveySubmission = Omit<IntakeSurvey, "responses">;

export const submitIntakeSurvey = (
  guestId: number,
  responses: Record<string, unknown>,
  updateProfile: boolean,
) =>
  rpc<IntakeSurveySubmission>("submit_intake_survey", {
    p_guest_id: guestId,
    p_responses: responses,
    p_update_profile: updateProfile,
  });

export const getIntakeSurvey = (guestId: number) =>
  rpc<IntakeSurvey | null>("get_intake_survey", { p_guest_id: guestId });

export type SurveyPermissions = {
  canAdminister: boolean;
  canRead: boolean;
};

export const getSurveyPermissions = () => rpc<SurveyPermissions>("get_survey_permissions");

/** Ids of the given guests who already have an intake survey here (answers are never included). */
export const getIntakeSurveyStatus = (guestIds: number[]): Promise<number[]> =>
  guestIds.length === 0
    ? Promise.resolve([])
    : rpc<number[]>("list_intake_survey_status", { p_guest_ids: guestIds });

export const INTAKE_SURVEY_STATUS_QUERY_KEY = ["intake-survey-status"] as const;
