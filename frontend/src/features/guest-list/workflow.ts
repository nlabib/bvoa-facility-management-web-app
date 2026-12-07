import { formatDate } from "../../lib/dates";
import type { StorageBinOption } from "../../api/reservationApi";

export function compareBinOptions(first: StorageBinOption, second: StorageBinOption) {
  const firstLastUsed = first.lastUsedDate
    ? Date.parse(`${first.lastUsedDate}T00:00:00Z`)
    : Number.NEGATIVE_INFINITY;
  const secondLastUsed = second.lastUsedDate
    ? Date.parse(`${second.lastUsedDate}T00:00:00Z`)
    : Number.NEGATIVE_INFINITY;
  if (firstLastUsed !== secondLastUsed) return firstLastUsed - secondLastUsed;
  const freshnessOrder = Number(second.linensFresh === true) - Number(first.linensFresh === true);
  if (freshnessOrder !== 0) return freshnessOrder;
  return first.label - second.label;
}

/**
 * The newest Guest List staff may open. A date's list opens at 12:00 PM
 * Eastern; until then the previous day's list stays current so staff can
 * still record breakfast attendance and early or late departures on it.
 */
export function currentCalendarDate(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    })
      .formatToParts(now)
      .map((part) => [part.type, Number(part.value)]),
  );
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function currentServiceDate(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, Number(part.value)]),
  );
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  if (parts.hour < 12) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** The current service date when the page loaded. */
export const today = currentServiceDate();

const terminalStatuses = [
  "NO_SHOW",
  "CANCELLED_EARLY",
  "CANCELLED_LATE",
  "LEFT_EARLY",
  "LEFT_LATE",
];
export const selectableStatuses = ["CALLED_IN", "CHECKED_IN", "OVERFLOW", ...terminalStatuses];
const binClearingStatuses = new Set([
  "CALLED_IN",
  "NO_SHOW",
  "CANCELLED_EARLY",
  "CANCELLED_LATE",
  "LEFT_EARLY",
  "LEFT_LATE",
]);

export function displayDate(value: string) {
  return formatDate(value);
}

export function statusClearsBin(status: string) {
  return binClearingStatuses.has(status);
}

export function showsCheckInConfirmation(status: string) {
  return status === "CHECKED_IN" || status === "OVERFLOW";
}

export function canSelectBin(status: string) {
  return status === "CHECKED_IN" || status === "OVERFLOW" || status === "BIN_ASSIGNED";
}

export function formatStatus(status: string) {
  return status
    .toLowerCase()
    .split("_")
    .map((word) => (word.length === 0 ? word : `${word[0].toUpperCase()}${word.slice(1)}`))
    .join("-");
}

export function formatLateArrivalReason(reason: string | null) {
  if (!reason) return "—";
  const formatted = reason.toLowerCase();
  return `${formatted[0].toUpperCase()}${formatted.slice(1)}`;
}
