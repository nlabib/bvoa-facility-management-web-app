import { describe, expect, it } from "vitest";
import {
  canSelectBin,
  currentCalendarDate,
  currentServiceDate,
  displayDate,
  formatLateArrivalReason,
  formatStatus,
  statusClearsBin,
} from "./workflow";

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
    expect(displayDate("2026-10-31")).toBe("10-31-2026");
    expect(formatLateArrivalReason("WORK")).toBe("Work");
    expect(formatLateArrivalReason(null)).toBe("—");
  });

  it("releases bins only for statuses that end the stay", () => {
    expect(statusClearsBin("CHECKED_OUT")).toBe(true);
    expect(statusClearsBin("CHECKED_IN")).toBe(false);
    expect(canSelectBin("OVERFLOW")).toBe(true);
    expect(canSelectBin("NO_SHOW")).toBe(false);
  });
});
