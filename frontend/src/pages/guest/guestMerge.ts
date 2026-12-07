import axios from "axios";

/** What moves to the kept profile; matches merge_guest in the database. */
export const MERGED_RECORDS =
  "stays and guest-list history, suspensions, programs, emergency contacts, activities and the intake survey";

export function mergeErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    if (error.response?.status === 403) return "You don't have permission to merge guest profiles.";
    const message = error.response?.data?.message;
    if (message) return message;
  }
  return "The profiles could not be merged. Please try again.";
}
