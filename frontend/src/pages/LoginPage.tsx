import { useNavigate } from "@tanstack/react-router";
import { useState, type SubmitEvent } from "react";
import { signIn, signUp } from "../services/auth";

export default function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleMode = () => {
    setMode((m) => (m === "signIn" ? "signUp" : "signIn"));
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsSubmitting(true);

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");

    try {
      if (mode === "signIn") {
        await signIn(email, password);
        await navigate({ to: "/dashboard" });
      } else {
        const confirmPassword = String(form.get("confirmPassword") ?? "");
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
        const signedIn = await signUp(email, password);
        if (signedIn) {
          await navigate({ to: "/dashboard" });
        } else {
          setMode("signIn");
          setNotice(
            "Check your email for a confirmation link, then sign in. An administrator must approve your account before you can see guest data.",
          );
        }
      }
    } catch (submitError) {
      if (mode === "signIn") {
        const message = submitError instanceof Error ? submitError.message : "";
        if (message.includes("Invalid login credentials")) {
          setError("Email or password is incorrect.");
        } else if (message.includes("Email not confirmed")) {
          setError("Please confirm your email address first, using the link we sent you.");
        } else {
          setError("Unable to sign in. Please try again.");
        }
      } else {
        setError(
          submitError instanceof Error && submitError.message
            ? submitError.message
            : "Unable to create the account.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form key={mode} onSubmit={handleSubmit} className="space-y-4">
      <h1 className="text-2xl font-bold">
        {mode === "signIn" ? "Sign in" : "Create account"}
      </h1>

      {error && (
        <p className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      {notice && (
        <p className="rounded border border-green-300 bg-green-50 p-2 text-sm text-green-800" role="status">
          {notice}
        </p>
      )}

      <input
        type="email"
        name="email"
        placeholder="Email"
        required
        autoComplete="email"
        className="w-full rounded border p-2"
      />

      <input
        type="password"
        name="password"
        placeholder="Password"
        required
        minLength={mode === "signUp" ? 8 : undefined}
        autoComplete={mode === "signIn" ? "current-password" : "new-password"}
        className="w-full rounded border p-2"
      />

      {mode === "signUp" && (
        <input
          type="password"
          name="confirmPassword"
          placeholder="Confirm password"
          required
          autoComplete="new-password"
          className="w-full rounded border p-2"
        />
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full cursor-pointer rounded bg-blue-600 p-2 text-white hover:bg-blue-700"
      >
        {mode === "signIn"
          ? isSubmitting
            ? "Signing in…"
            : "Sign in"
          : isSubmitting
            ? "Creating account…"
            : "Create account"}
      </button>

      <p className="text-center text-sm">
        <button
          type="button"
          onClick={toggleMode}
          className="cursor-pointer text-blue-600 hover:underline"
        >
          {mode === "signIn"
            ? "New staff member? Create an account"
            : "Already have an account? Sign in"}
        </button>
      </p>
    </form>
  );
}
