import { describe, expect, it } from "vitest";
import { formatDate, formatTime, shiftDate } from "./dates";

describe("formatDate", () => {
  it("formats calendar dates without a time-zone shift", () => {
    expect(formatDate("2026-12-04")).toBe("Dec 4, 2026");
    expect(formatDate("2026-01-01")).toBe("Jan 1, 2026");
  });

  it("uses the date part of an Eastern timestamp", () => {
    expect(formatDate("2026-12-04T23:30:00")).toBe("Dec 4, 2026");
  });

  it("converts offset-bearing timestamps to the Eastern calendar date", () => {
    expect(formatDate("2026-12-05T02:30:00Z")).toBe("Dec 4, 2026");
    expect(formatDate("2026-12-05T02:30:00+00")).toBe("Dec 4, 2026");
    expect(formatDate("2026-07-05T03:30:00+00:00")).toBe("Jul 4, 2026");
  });

  it("shows the fallback for missing dates", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined, "Never")).toBe("Never");
    expect(formatDate("", "Not recorded")).toBe("Not recorded");
  });
});

describe("formatTime", () => {
  it("uses a 12-hour clock", () => {
    expect(formatTime("2026-12-04T19:05:00")).toBe("7:05 PM");
    expect(formatTime("00:15")).toBe("12:15 AM");
    expect(formatTime("12:00")).toBe("12:00 PM");
  });

  it("converts offset-bearing timestamps to Eastern time", () => {
    expect(formatTime("2026-12-05T02:30:00Z")).toBe("9:30 PM");
    expect(formatTime("2026-07-05T03:30:00+00:00")).toBe("11:30 PM");
  });
});

describe("shiftDate", () => {
  it("moves across month and year boundaries", () => {
    expect(shiftDate("2026-03-02", -6)).toBe("2026-02-24");
    expect(shiftDate("2027-01-03", -6)).toBe("2026-12-28");
  });
});
