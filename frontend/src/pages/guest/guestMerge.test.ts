import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";
import { MERGED_RECORDS, mergeErrorMessage } from "./guestMerge";

function rpcError(status: number, message: string) {
  const headers = new AxiosHeaders();
  return new AxiosError(message, String(status), undefined, undefined, {
    status,
    statusText: message,
    data: { message },
    headers,
    config: { headers },
  });
}

describe("guest merge", () => {
  it("tells staff that stays and the survey move too", () => {
    expect(MERGED_RECORDS).toMatch(/stays/);
    expect(MERGED_RECORDS).toMatch(/intake survey/);
  });

  it("shows the database's reason when a merge is refused", () => {
    const message =
      "Both profiles are on the guest list for Dec 4, 2026. Remove one of them from that night's list, then merge.";
    expect(mergeErrorMessage(rpcError(409, message))).toBe(message);
  });

  it("explains missing permission", () => {
    expect(mergeErrorMessage(rpcError(403, "Forbidden"))).toMatch(/permission/);
  });

  it("falls back to a generic message", () => {
    expect(mergeErrorMessage(new Error("boom"))).toMatch(/could not be merged/);
  });
});
