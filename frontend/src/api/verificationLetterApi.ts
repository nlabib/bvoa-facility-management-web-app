import { rpc } from "../services/rpc";

export interface StayPeriod {
  /** YYYY-MM-DD */
  from: string;
  /** YYYY-MM-DD */
  to: string;
  nights: number;
}

export interface VerificationLetter {
  facilityName: string;
  facilityAddress: string | null;
  guestId: number;
  guestName: string;
  dateOfBirth: string | null;
  /** Start of the requested range; null means since the first stay. */
  from: string | null;
  to: string;
  issuedOn: string;
  issuedBy: string;
  totalNights: number;
  firstNight: string | null;
  lastNight: string | null;
  periods: StayPeriod[];
}

export function getVerificationLetter(
  guestId: number,
  from: string | null,
  to: string | null,
): Promise<VerificationLetter> {
  return rpc<VerificationLetter>("get_verification_letter", {
    p_guest_id: guestId,
    p_from: from || null,
    p_to: to || null,
  });
}

/** "June 1, 1975" from a YYYY-MM-DD date, without time-zone shifts. */
export function formatLetterDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function nightsLabel(count: number): string {
  return `${count} night${count === 1 ? "" : "s"}`;
}

/** "November 1, 2026 to November 3, 2026 (3 nights)", or one date for a single night. */
export function formatStayPeriod(period: StayPeriod): string {
  const dates =
    period.from === period.to
      ? formatLetterDate(period.from)
      : `${formatLetterDate(period.from)} to ${formatLetterDate(period.to)}`;
  return `${dates} (${nightsLabel(period.nights)})`;
}
