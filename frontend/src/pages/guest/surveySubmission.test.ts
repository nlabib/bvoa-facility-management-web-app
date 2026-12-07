import { describe, expect, it } from "vitest";
import { isInactiveDependent, surveyResponsesForSubmission } from "./surveySubmission";

describe("survey submission", () => {
  it("omits unanswered fields while retaining answers", () => {
    expect(
      surveyResponsesForSubmission({ firstName: "", gender: "Man", lastName: "  " }, {}),
    ).toEqual({ gender: "Man" });
  });

  it("sends explicit clears for previously answered optional names", () => {
    expect(
      surveyResponsesForSubmission(
        { middleNames: "", lastName: "", preferredName: "", dateOfBirth: "" },
        { middleNames: "Lee", lastName: "Smith", preferredName: "Pat", dateOfBirth: "1980-01-01" },
      ),
    ).toEqual({ middleNames: "", lastName: "", preferredName: "" });
  });

  it("permits dependent answers to clear when their parent answer makes them inapplicable", () => {
    const responses = {
      veteran: "No",
      militaryBranch: "",
      physicalDisability: "No",
      disabilityAffectsMovement: "",
      mobilityDisabilityDetails: "",
      childrenCount: "0",
      childrenAreGuests: "",
    };
    const original = {
      militaryBranch: "Navy/Navy Reserves",
      disabilityAffectsMovement: "Yes",
      mobilityDisabilityDetails: "Uses a cane",
      childrenAreGuests: "A guest",
    };
    expect(surveyResponsesForSubmission(responses, original)).toEqual(responses);
    expect(isInactiveDependent("militaryBranch", { veteran: "" })).toBe(false);
    expect(isInactiveDependent("childrenAreGuests", { childrenCount: "" })).toBe(false);
    expect(isInactiveDependent("childrenAreGuests", { childrenCount: "0.0" })).toBe(true);
  });
});
