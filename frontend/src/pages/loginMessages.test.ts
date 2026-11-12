import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./loginMessages";

describe("authErrorMessage", () => {
  it("explains wrong credentials on sign-in", () => {
    expect(authErrorMessage("signIn", new Error("Invalid login credentials"))).toBe(
      "Email or password is incorrect.",
    );
  });

  it("asks the person to confirm their email", () => {
    expect(authErrorMessage("signIn", new Error("Email not confirmed"))).toMatch(/confirm your email/);
  });

  it("falls back to a generic sign-in message", () => {
    expect(authErrorMessage("signIn", new Error("boom"))).toBe("Unable to sign in. Please try again.");
    expect(authErrorMessage("signIn", "not an error")).toBe("Unable to sign in. Please try again.");
  });

  it("reports network failures in either mode", () => {
    expect(authErrorMessage("signIn", new TypeError("Failed to fetch"))).toMatch(/Can't reach the server/);
    expect(authErrorMessage("signUp", new TypeError("Failed to fetch"))).toMatch(/Can't reach the server/);
  });

  it("points existing users back to sign-in", () => {
    expect(authErrorMessage("signUp", new Error("User already registered"))).toMatch(/Sign in instead/);
  });

  it("passes other sign-up errors through", () => {
    expect(authErrorMessage("signUp", new Error("Password should be at least 8 characters"))).toBe(
      "Password should be at least 8 characters",
    );
    expect(authErrorMessage("signUp", null)).toBe("Unable to create the account. Please try again.");
  });
});
