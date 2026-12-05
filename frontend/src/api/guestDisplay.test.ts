import { describe, expect, it } from "vitest";
import type { Guest } from "../features/guests/guestApi";
import { formatGuestSearchName } from "./guestDisplay";

const guest = (fields: Partial<Guest>): Guest => ({
  id: 1,
  name: "",
  disabilityAffectsMovement: false,
  ...fields,
});

describe("formatGuestSearchName", () => {
  it("shows the preferred name next to the legal name with a middle initial", () => {
    expect(
      formatGuestSearchName(
        guest({
          firstName: "Robert",
          middleNames: "James Lee",
          lastName: "Smith",
          preferredName: "Bobby",
        }),
      ),
    ).toBe("“Bobby” — Robert J. Smith");
  });

  it("falls back to the legacy name, then a placeholder", () => {
    expect(formatGuestSearchName(guest({ name: " Jane Doe " }))).toBe("Jane Doe");
    expect(formatGuestSearchName(guest({ firstName: "  ", preferredName: "" }))).toBe(
      "Unnamed guest",
    );
  });
});
