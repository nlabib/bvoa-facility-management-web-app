import { describe, expect, it } from "vitest";
import { authErrorMessage, passwordResetErrorMessage } from "./loginMessages";

describe("authErrorMessage", () => {
  it("explains wrong credentials on sign-in", () => {
    expect(authErrorMessage("signIn", new Error("Invalid login credentials"))).toBe(
      "Email or password is incorrect.",
    );
  });

  it("asks the person to confirm their email", () => {
    expect(authErrorMessage("signIn", new Error("Email not confirmed"))).toMatch(
      /confirm your email/,
    );
  });

  it("falls back to a generic sign-in message", () => {
    expect(authErrorMessage("signIn", new Error("boom"))).toBe(
      "Unable to sign in. Please try again.",
    );
    expect(authErrorMessage("signIn", "not an error")).toBe("Unable to sign in. Please try again.");
  });

  it("reports network failures in either mode", () => {
    expect(authErrorMessage("signIn", new TypeError("Failed to fetch"))).toMatch(
      /Can't reach the server/,
    );
    expect(authErrorMessage("signUp", new TypeError("Failed to fetch"))).toMatch(
      /Can't reach the server/,
    );
  });

  it("points existing users back to sign-in", () => {
    expect(authErrorMessage("signUp", new Error("User already registered"))).toMatch(
      /Sign in instead/,
    );
  });

  it("passes other sign-up errors through", () => {
    expect(authErrorMessage("signUp", new Error("Password should be at least 8 characters"))).toBe(
      "Password should be at least 8 characters",
    );
    expect(authErrorMessage("signUp", null)).toBe(
      "Unable to create the account. Please try again.",
    );
  });
});

describe("passwordResetErrorMessage", () => {
  it("explains rate limits", () => {
    expect(
      passwordResetErrorMessage(
        new Error("For security purposes, you can only request this after 42 seconds."),
      ),
    ).toMatch(/Too many attempts/);
    expect(passwordResetErrorMessage(new Error("email rate limit exceeded"))).toMatch(
      /Too many attempts/,
    );
  });

  it("explains a reused password", () => {
    expect(
      passwordResetErrorMessage(
        new Error("New password should be different from the old password."),
      ),
    ).toMatch(/haven't used/);
  });

  it("explains an expired link", () => {
    expect(passwordResetErrorMessage(new Error("Auth session missing!"))).toMatch(/expired/);
  });

  it("reports network failures and falls back to a generic message", () => {
    expect(passwordResetErrorMessage(new TypeError("Failed to fetch"))).toMatch(
      /Can't reach the server/,
    );
    expect(passwordResetErrorMessage(undefined)).toBe("Something went wrong. Please try again.");
  });

  it("explains when Supabase can't send the reset email (#105)", () => {
    expect(passwordResetErrorMessage(new Error("Email address not authorized"))).toMatch(
      /contact your administrator/,
    );
    expect(passwordResetErrorMessage(new Error("Error sending recovery email"))).toMatch(
      /contact your administrator/,
    );
  });
});

describe("sign-up email delivery", () => {
  it("explains when Supabase can't send the confirmation email", () => {
    expect(authErrorMessage("signUp", new Error("Error sending confirmation email"))).toMatch(
      /contact your administrator/,
    );
    expect(authErrorMessage("signUp", new Error("Email address not authorized"))).toMatch(
      /contact your administrator/,
    );
  });

  it("explains sign-up rate limits", () => {
    expect(authErrorMessage("signUp", new Error("email rate limit exceeded"))).toMatch(
      /Too many attempts/,
    );
  });
});
