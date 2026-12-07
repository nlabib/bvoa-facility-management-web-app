import { describe, expect, it } from "vitest";
import { linkErrorFromUrl, recoveryRedirectTarget } from "./recoveryLink";

describe("recoveryRedirectTarget", () => {
  it("sends a recovery link that landed on the root to /reset-password, keeping the hash", () => {
    expect(
      recoveryRedirectTarget({ pathname: "/", search: "", hash: "#access_token=x&type=recovery" }),
    ).toBe("/reset-password#access_token=x&type=recovery");
  });

  it("handles recovery links on /login and in the query string", () => {
    expect(
      recoveryRedirectTarget({ pathname: "/login", search: "?type=recovery&code=c", hash: "" }),
    ).toBe("/reset-password?type=recovery&code=c");
  });

  it("leaves other links and pages alone", () => {
    expect(
      recoveryRedirectTarget({ pathname: "/", search: "", hash: "#access_token=x&type=signup" }),
    ).toBeNull();
    expect(recoveryRedirectTarget({ pathname: "/login", search: "", hash: "" })).toBeNull();
    expect(
      recoveryRedirectTarget({ pathname: "/reset-password", search: "", hash: "#type=recovery" }),
    ).toBeNull();
  });
});

describe("linkErrorFromUrl", () => {
  it("reads the error description from the hash", () => {
    expect(
      linkErrorFromUrl({
        search: "",
        hash: "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
      }),
    ).toBe("Email link is invalid or has expired");
  });

  it("reads errors from the query string and falls back to the code", () => {
    expect(linkErrorFromUrl({ search: "?error=access_denied", hash: "" })).toBe("access_denied");
    expect(linkErrorFromUrl({ search: "", hash: "#error_code=otp_expired" })).toBe("otp_expired");
  });

  it("returns null for a valid link", () => {
    expect(linkErrorFromUrl({ search: "", hash: "#access_token=x&type=recovery" })).toBeNull();
  });
});
