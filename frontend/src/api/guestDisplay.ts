import type { Guest } from "../features/guests/guestApi";

/** A concise search label that distinguishes a preferred name from the legal name. */
export function formatGuestSearchName(guest: Guest) {
  const preferredName = guest.preferredName?.trim();
  const middleInitial = guest.middleNames?.trim().match(/\S/)?.[0];
  const legalName = [
    guest.firstName?.trim(),
    middleInitial ? `${middleInitial}.` : undefined,
    guest.lastName?.trim(),
  ]
    .filter(Boolean)
    .join(" ");
  const legacyName = guest.name?.trim();

  if (preferredName && legalName) return `“${preferredName}” — ${legalName}`;
  return preferredName ? `“${preferredName}”` : legalName || legacyName || "Unnamed guest";
}
