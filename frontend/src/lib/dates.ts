/**
 * One date style for the whole app: "Dec 4, 2026" and "7:05 PM".
 *
 * Calendar dates and offset-free Eastern timestamps are read as written.
 * Timestamps with an explicit offset are converted to Eastern time.
 */
function easternInstant(value: string): Date | null {
  if (!/T.*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value)) return null;
  const normalized = value.replace(/([+-]\d{2})$/, "$1:00");
  const instant = new Date(normalized);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

export function formatDate(value: string | null | undefined, empty = "—"): string {
  if (!value) return empty;
  const instant = easternInstant(value);
  if (instant) {
    return instant.toLocaleDateString("en-US", {
      timeZone: "America/New_York",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match.map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** "7:05 PM" from "19:05" or from a timestamp such as "2026-12-04T19:05:00". */
export function formatTime(value: string | null | undefined, empty = "—"): string {
  if (!value) return empty;
  const instant = easternInstant(value);
  if (instant) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(instant);
  }
  const match = /(?:T|^)(\d{2}):(\d{2})/.exec(value);
  if (!match) return value;
  const hours = Number(match[1]);
  const minutes = match[2];
  const suffix = hours < 12 ? "AM" : "PM";
  return `${hours % 12 === 0 ? 12 : hours % 12}:${minutes} ${suffix}`;
}

/** The calendar date `days` before a YYYY-MM-DD date, as YYYY-MM-DD. */
export function shiftDate(value: string, days: number): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
