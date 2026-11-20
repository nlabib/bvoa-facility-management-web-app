
import { describe, expect, it } from "vitest";
import { validateSurvey } from "./surveyValidation";

describe("validateSurvey", () => {
  it("accepts valid survey responses", () => {
    const errors = validateSurvey({
      currentHomelessYears: "2",
      homelessInstancesLast3Years: "2",
      employment: "Part-time",
      veteran: "No",
    });

    expect(errors).toEqual({});
  });

  it("allows optional questions to remain unanswered", () => {
    expect(validateSurvey({})).toEqual({});
  });

  it("rejects negative numbers", () => {
    const errors = validateSurvey({
      currentHomelessYears: "-5",
    });

    expect(errors.currentHomelessYears).toBeDefined();
  });

  it("rejects non-numeric input", () => {
    const errors = validateSurvey({
      currentHomelessYears: "abc",
    });

    expect(errors.currentHomelessYears).toBeDefined();
  });

  it("rejects decimal values for whole-number questions", () => {
    const errors = validateSurvey({
      homelessInstancesLast3Years: "2.5",
    });

    expect(errors.homelessInstancesLast3Years).toBeDefined();
  });

  it("rejects a month count above eleven", () => {
    const errors = validateSurvey({
      currentHomelessMonths: "12",
    });

    expect(errors.currentHomelessMonths).toBeDefined();
  });

  it("rejects negative child counts", () => {
    const errors = validateSurvey({
      childrenCount: "-1",
    });

    expect(errors.childrenCount).toBeDefined();
  });

  it("rejects invalid dropdown options", () => {
    const errors = validateSurvey({
      veteran: "Maybe",
    });

    expect(errors.veteran).toBeDefined();
  });

  it("accepts valid dropdown options", () => {
    const errors = validateSurvey({
      veteran: "Yes",
    });

    expect(errors).toEqual({});
  });

  it("returns errors for multiple invalid responses", () => {
    const errors = validateSurvey({
      currentHomelessYears: "-5",
      homelessInstancesLast3Years: "2.5",
      veteran: "Maybe",
    });

    expect(Object.keys(errors)).toHaveLength(3);
  });
});
