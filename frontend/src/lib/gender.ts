export const genderOptions = [
  "Male",
  "Female",
  "Non-Binary",
  "Transgender Male",
  "Transgender Female",
] as const;

export const otherGenderOption = "__other_gender__";

export function splitGender(value: string | null | undefined) {
  if (!value) return { selection: "", customGender: "" };
  const normalized = value === "Non-binary" || value === "Non-Binary" ? "Non-Binary" : value;
  return (genderOptions as readonly string[]).includes(normalized)
    ? { selection: normalized, customGender: "" }
    : { selection: otherGenderOption, customGender: value };
}

export function submittedGender(selection: string, customGender: string): string | null {
  if (!selection) return null;
  return selection === otherGenderOption ? customGender.trim() || null : selection;
}

/** Matches the facility's room-assignment policy. Unspecified rooms are open to all guests. */
export function roomGenderAllows(guestGender: string | null, roomGender: string | null): boolean {
  const guest = guestGender?.trim().toLocaleLowerCase() ?? "";
  const room = roomGender?.trim().toLocaleLowerCase() ?? "";
  if (!room) return true;
  if (!guest) return false;
  if (guest === "non-binary" || guest === "nonbinary") return true;
  if (room === "non-binary" || room === "nonbinary") return false;
  if (guest === "male") return room === "male";
  if (guest === "transgender male") return room === "male" || room === "transgender male";
  if (guest === "female") return room === "female";
  if (guest === "transgender female") return room === "female" || room === "transgender female";
  return guest === room;
}
