import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("../services/rpc", () => ({ facilityId: 1, rpc: (...args: unknown[]) => rpc(...args) }));

const { getIntakeSurveyStatus } = await import("./surveyApi");

describe("intake survey status on the guest list", () => {
  beforeEach(() => rpc.mockReset());

  it("asks which listed guests already have a survey", async () => {
    rpc.mockResolvedValue([4]);
    await expect(getIntakeSurveyStatus([4, 9])).resolves.toEqual([4]);
    expect(rpc).toHaveBeenCalledWith("list_intake_survey_status", { p_guest_ids: [4, 9] });
  });

  it("skips the request when no listed guest has a profile", async () => {
    await expect(getIntakeSurveyStatus([])).resolves.toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });
});
