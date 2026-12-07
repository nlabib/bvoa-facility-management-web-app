import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";
import { binAssignmentErrorMessage } from "./binAssignmentError";

describe("bin assignment errors", () => {
  it("shows the server's specific conflict reason", () => {
    const headers = new AxiosHeaders();
    const error = new AxiosError("conflict", "409", undefined, undefined, {
      status: 409,
      statusText: "Conflict",
      headers,
      config: { headers },
      data: { message: "This bin is reserved for its program until the check-in deadline" },
    });
    expect(binAssignmentErrorMessage(error)).toBe(
      "This bin is reserved for its program until the check-in deadline",
    );
  });
  it("provides a safe fallback for other failures", () => {
    expect(binAssignmentErrorMessage(new Error("network"))).toBe(
      "Could not update the bin assignment. Please try again.",
    );
  });
});
