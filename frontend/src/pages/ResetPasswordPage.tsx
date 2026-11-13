import { Link, useNavigate } from "@tanstack/react-router";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { useEffect, useId, useState, type SubmitEvent } from "react";
import {
  AuthHeader,
  FieldLabel,
  FormError,
  inputClass,
  PasswordInput,
  primaryButtonClass,
  SubmitButton,
} from "../components/auth/AuthUi";
import { changePassword } from "../services/auth";
import { supabase } from "../services/supabase";
import { MIN_PASSWORD_LENGTH, passwordResetErrorMessage } from "./loginMessages";

type LinkState = "checking" | "ready" | "invalid";

/** Reads the error Supabase puts in the URL when a reset link is expired or already used. */
function linkErrorFromUrl(): string | null {
  const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
  return params.get("error_description") ?? params.get("error");
}

/**
 * Opened from the password-reset email. Supabase signs the person in from the
 * link, so all that is left is to choose a new password.
 */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const ids = useId();
  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [linkError] = useState(linkErrorFromUrl);
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    // getSession waits for the client to finish reading the link's token from the URL.
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setLinkState(data.session && !linkError ? "ready" : "invalid");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && session && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN")) setLinkState("ready");
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [linkError]);

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setMismatch(false);

    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("confirmPassword") ?? "")) {
      setMismatch(true);
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      await changePassword(password);
      await navigate({ to: "/dashboard" });
    } catch (saveError) {
      setError(passwordResetErrorMessage(saveError));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (linkState === "checking") {
    return (
      <div>
        <AuthHeader />
        <p role="status" className="flex items-center justify-center gap-2 py-8 text-base text-gray-600">
          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
          Checking your reset link…
        </p>
      </div>
    );
  }

  if (linkState === "invalid") {
    return (
      <div>
        <AuthHeader />
        <section role="alert" className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-700">
            <CircleAlert aria-hidden="true" size={28} />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-gray-900">This link has expired</h1>
          <p className="mt-2 text-base text-gray-600">
            Reset links work once and expire after a while. Request a new one from the sign-in page.
          </p>
          <Link to="/login" className={`${primaryButtonClass} mt-8`}>
            Back to sign in
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div>
      <AuthHeader />
      <form onSubmit={handleSubmit} aria-labelledby={`${ids}-heading`} className="space-y-5">
        <div>
          <h1 id={`${ids}-heading`} className="text-2xl font-bold text-gray-900">
            Choose a new password
          </h1>
          <p className="mt-1 text-base text-gray-600">You'll be signed in once it's saved.</p>
        </div>

        <FormError message={error} />

        <div className="space-y-1.5">
          <FieldLabel htmlFor={`${ids}-password`}>New password</FieldLabel>
          <PasswordInput
            id={`${ids}-password`}
            name="password"
            visible={showPassword}
            onToggleVisible={() => setShowPassword((s) => !s)}
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoComplete="new-password"
            autoFocus
            disabled={isSubmitting}
            aria-describedby={`${ids}-hint`}
          />
          <p id={`${ids}-hint`} className="text-sm text-gray-600">
            At least {MIN_PASSWORD_LENGTH} characters.
          </p>
        </div>

        <div className="space-y-1.5">
          <FieldLabel htmlFor={`${ids}-confirm`}>Confirm new password</FieldLabel>
          <input
            id={`${ids}-confirm`}
            type={showPassword ? "text" : "password"}
            name="confirmPassword"
            required
            autoComplete="new-password"
            disabled={isSubmitting}
            aria-invalid={mismatch}
            onChange={() => mismatch && setMismatch(false)}
            className={inputClass}
          />
        </div>

        <SubmitButton busy={isSubmitting} busyText="Saving…">
          Save password and sign in
        </SubmitButton>
      </form>
    </div>
  );
}
