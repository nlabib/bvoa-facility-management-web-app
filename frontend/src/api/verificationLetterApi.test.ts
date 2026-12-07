import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("../services/rpc", () => ({ facilityId: 1, rpc: (...args: unknown[]) => rpc(...args) }));

const { formatLetterDate, formatStayPeriod, getVerificationLetter, nightsLabel } =
  await import("./verificationLetterApi");

describe("third-party verification letter", () => {
  beforeEach(() => rpc.mockReset());

  it("requests the letter for a guest and date range", async () => {
    rpc.mockResolvedValue({});
    await getVerificationLetter(5, "2026-11-01", "2026-11-30");
    expect(rpc).toHaveBeenCalledWith("get_verification_letter", {
      p_guest_id: 5,
      p_from: "2026-11-01",
      p_to: "2026-11-30",
    });
  });

  it("sends blank dates as null so the database uses its defaults", async () => {
    rpc.mockResolvedValue({});
    await getVerificationLetter(5, "", null);
    expect(rpc).toHaveBeenCalledWith("get_verification_letter", {
      p_guest_id: 5,
      p_from: null,
      p_to: null,
    });
  });

  it("formats dates and stay periods for the letter", () => {
    expect(formatLetterDate("1975-06-01")).toBe("June 1, 1975");
    expect(nightsLabel(1)).toBe("1 night");
    expect(formatStayPeriod({ from: "2026-11-01", to: "2026-11-03", nights: 3 })).toBe(
      "November 1, 2026 to November 3, 2026 (3 nights)",
    );
    expect(formatStayPeriod({ from: "2026-11-10", to: "2026-11-10", nights: 1 })).toBe(
      "November 10, 2026 (1 night)",
    );
  });
});
