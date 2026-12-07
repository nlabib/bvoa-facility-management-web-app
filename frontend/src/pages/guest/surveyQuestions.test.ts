import { describe, expect, it } from "vitest";
import { isOtherSurveyGender, otherSurveyGender, surveySections } from "./surveyQuestions";

describe("survey custom gender option", () => {
  it("recognizes the actual choice and older capitalization", () => {
    const question = surveySections
      .flatMap((section) => section.questions)
      .find((item) => item.id === "gender");
    expect(question?.options).toContain(otherSurveyGender);
    expect(isOtherSurveyGender(otherSurveyGender)).toBe(true);
    expect(isOtherSurveyGender("Another identity not listed")).toBe(true);
    expect(isOtherSurveyGender("Male")).toBe(false);
    expect(isOtherSurveyGender(undefined)).toBe(false);
  });
});
