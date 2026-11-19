
import { describe, expect, it } from "vitest";
import { validateSurvey } from "./surveyValidation";

describe("validateSurvey", () => {
  it("accepts valid survey responses", () => {
    const errors = validateSurvey({
      placeOfOrigin: "Athens, Georgia",
      monthsInAthens: "24",
      homelessEpisodes: "2",
      employmentStatus: "Employed part-time",
      veteranStatus: "No",
    });

    expect(errors).toEqual({});
  });

  it("allows optional questions to remain unanswered", () => {
    expect(validateSurvey({})).toEqual({});
  });

  it("rejects negative numbers", () => {
    const errors = validateSurvey({
      monthsInAthens: "-5",
    });

    expect(errors.monthsInAthens).toBeDefined();
  });

  it("rejects non-numeric input", () => {
    const errors = validateSurvey({
      monthsInAthens: "abc",
    });

    expect(errors.monthsInAthens).toBeDefined();
  });

  it("rejects decimal values for whole-number questions", () => {
    const errors = validateSurvey({
      homelessEpisodes: "2.5",
    });

    expect(errors.homelessEpisodes).toBeDefined();
  });

  it("rejects future years", () => {
    const errors = validateSurvey({
      firstHomelessYear: String(new Date().getFullYear() + 1),
    });

    expect(errors.firstHomelessYear).toBeDefined();
  });

  it("rejects years below the minimum", () => {
    const errors = validateSurvey({
      firstHomelessYear: "1899",
    });

    expect(errors.firstHomelessYear).toBeDefined();
  });

  it("rejects invalid dropdown options", () => {
    const errors = validateSurvey({
      veteranStatus: "Maybe",
    });

    expect(errors.veteranStatus).toBeDefined();
  });

  it("accepts valid dropdown options", () => {
    const errors = validateSurvey({
      veteranStatus: "Yes",
    });

    expect(errors).toEqual({});
  });

  it("returns errors for multiple invalid responses", () => {
    const errors = validateSurvey({
      monthsInAthens: "-5",
      homelessEpisodes: "2.5",
      veteranStatus: "Maybe",
    });

    expect(Object.keys(errors)).toHaveLength(3);
  });
});
