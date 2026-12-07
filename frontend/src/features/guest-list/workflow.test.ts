import { describe, expect, it } from "vitest";
import {
  canSelectBin,
  compareBinOptions,
  currentCalendarDate,
  currentServiceDate,
  displayDate,
  formatLateArrivalReason,
  formatStatus,
  showsCheckInConfirmation,
  statusClearsBin,
} from "./workflow";
import type { StorageBinOption } from "../../api/reservationApi";

describe("currentServiceDate", () => {
  it("keeps the previous day's list open before noon Eastern", () => {
    // 11:59 AM EDT on June 15
    expect(currentServiceDate(new Date("2026-06-15T15:59:00Z"))).toBe("2026-06-14");
  });

  it("opens the day's list at noon Eastern", () => {
    expect(currentServiceDate(new Date("2026-06-15T16:00:00Z"))).toBe("2026-06-15");
  });

  it("rolls back across a month boundary", () => {
    // 9:00 AM EST on March 1
    expect(currentServiceDate(new Date("2026-03-01T14:00:00Z"))).toBe("2026-02-28");
  });
});

describe("currentCalendarDate", () => {
  it("uses the Eastern date, not the UTC date", () => {
    // 11:30 PM EST on January 9 is already January 10 in UTC
    expect(currentCalendarDate(new Date("2026-01-10T04:30:00Z"))).toBe("2026-01-09");
  });
});

describe("Guest List status helpers", () => {
  it("formats statuses and dates for display", () => {
    expect(formatStatus("CANCELLED_EARLY")).toBe("Cancelled-Early");
    expect(displayDate("2026-10-31")).toBe("Oct 31, 2026");
    expect(formatLateArrivalReason("WORK")).toBe("Work");
    expect(formatLateArrivalReason(null)).toBe("—");
  });

  it("releases bins only for statuses that end the stay", () => {
    expect(statusClearsBin("LEFT_LATE")).toBe(true);
    expect(statusClearsBin("CHECKED_IN")).toBe(false);
    expect(canSelectBin("OVERFLOW")).toBe(true);
    expect(canSelectBin("NO_SHOW")).toBe(false);
  });

  it.each([
    ["CALLED_IN", true, false, false],
    ["CHECKED_IN", false, true, true],
    ["OVERFLOW", false, true, true],
    ["BIN_ASSIGNED", false, true, false],
    ["NO_SHOW", true, false, false],
    ["CANCELLED_EARLY", true, false, false],
    ["CANCELLED_LATE", true, false, false],
    ["LEFT_EARLY", true, false, false],
    ["LEFT_LATE", true, false, false],
  ])("applies list controls for %s", (status, clearsBin, allowsBin, showsConfirmation) => {
    expect(statusClearsBin(status)).toBe(clearsBin);
    expect(canSelectBin(status)).toBe(allowsBin);
    expect(showsCheckInConfirmation(status)).toBe(showsConfirmation);
  });
});

describe("bin recommendations", () => {
  it("orders never-used and least-recently-used bins first, with freshness and label as tie-breakers", () => {
    const bin = (label: number, linensFresh: boolean | null, lastUsedDate: string | null) =>
      ({ label, linensFresh, lastUsedDate }) as StorageBinOption;
    const bins = [
      bin(1, false, null),
      bin(5, true, "2026-01-02"),
      bin(4, true, null),
      bin(3, true, "2026-01-01"),
      bin(2, true, "2026-01-01"),
      bin(6, null, null),
    ];
    expect(bins.sort(compareBinOptions).map((item) => item.label)).toEqual([4, 1, 6, 2, 3, 5]);
  });
});
