
import { useNavigate } from "@tanstack/react-router";
import axios from "axios";
import { useState, type SubmitEvent } from "react";
import { signIn } from "../services/auth";

export default function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogin = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");

    try {
      await signIn(email, password);
      await navigate({ to: "/dashboard" });
    } catch (loginError) {
      setError(
        axios.isAxiosError(loginError) && loginError.response?.status === 401
          ? "Email or password is incorrect."
          : "Unable to sign in. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleLogin} className="space-y-4">
      <h1 className="text-2xl font-bold">Login</h1>

      {error && (
        <p className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <input
        type="email"
        name="email"
        placeholder="Email"
        required
        className="w-full rounded border p-2"
      />

      <input
        type="password"
        name="password"
        placeholder="Password"
        required
        className="w-full rounded border p-2"
      />

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full cursor-pointer rounded bg-blue-600 p-2 text-white hover:bg-blue-700"
      >
        {isSubmitting ? "Signing in…" : "Login"}
      </button>
    </form>
  );
}
