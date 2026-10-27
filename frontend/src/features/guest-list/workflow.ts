export const today = new Date().toISOString().slice(0, 10);

const terminalStatuses = ["NO_SHOW", "CANCELLED_EARLY", "CANCELLED_LATE", "LEFT_EARLY", "LEFT_LATE"];
export const selectableStatuses = ["CALLED_IN", "CHECKED_IN", "OVERFLOW", ...terminalStatuses];
const binClearingStatuses = new Set(["CALLED_IN", "NO_SHOW", "CANCELLED_EARLY", "CANCELLED_LATE"]);

export function displayDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${month}-${day}-${year}`;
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
  return status.toLowerCase().split("_").map((word) =>
    word.length === 0 ? word : `${word[0].toUpperCase()}${word.slice(1)}`).join("-");
}

export function formatLateArrivalReason(reason: string | null) {
  if (!reason) return "—";
  const formatted = reason.toLowerCase();
  return `${formatted[0].toUpperCase()}${formatted.slice(1)}`;
}
