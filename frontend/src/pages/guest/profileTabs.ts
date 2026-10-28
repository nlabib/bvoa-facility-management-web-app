/** Sections of a guest profile, in the order staff see them. */
export const guestProfileTabs = [
  "Profile",
  "Suspension",
  "Third Party Verification Letter",
  "Emergency Contacts",
  "Guest Survey",
  "Merge",
  "Delete",
] as const;

export type GuestProfileTab = (typeof guestProfileTabs)[number];

export function isGuestProfileTab(value: unknown): value is GuestProfileTab {
  return guestProfileTabs.includes(value as GuestProfileTab);
}
