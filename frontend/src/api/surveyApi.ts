import { rpc } from "../services/rpc";

export type IntakeSurvey = {
  id: number;
  guestId: number;
  responses: Record<string, unknown>;
  submittedAt: string;
  updatedAt: string;
};

export type IntakeSurveySubmission = Omit<IntakeSurvey, "responses">;

export const submitIntakeSurvey = (guestId: number, responses: Record<string, unknown>) =>
  rpc<IntakeSurveySubmission>("submit_intake_survey", { p_guest_id: guestId, p_responses: responses });

export const getIntakeSurvey = (guestId: number) =>
  rpc<IntakeSurvey | null>("get_intake_survey", { p_guest_id: guestId });
