import axios from "axios";

export function binAssignmentErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ message?: string }>(error) && error.response?.status === 409) {
    return error.response.data?.message || "That bin is unavailable. Please choose another bin.";
  }
  return "Could not update the bin assignment. Please try again.";
}
