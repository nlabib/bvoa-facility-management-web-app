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
import { linkErrorFromUrl } from "../lib/recoveryLink";
import { changePassword, signOut } from "../services/auth";
import { supabase } from "../services/supabase";
import { MIN_PASSWORD_LENGTH, passwordResetErrorMessage } from "./loginMessages";

type LinkState = "checking" | "ready" | "invalid";

/**
 * Opened from the password-reset email. Supabase signs the person in from the
 * link (PASSWORD_RECOVERY); they choose a new password, are signed out, and
 * sign in again with it on /login.
 */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const ids = useId();
  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [linkError] = useState(() => linkErrorFromUrl(window.location));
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
      if (active && session && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN"))
        setLinkState("ready");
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
      await signOut();
      await navigate({ to: "/login", search: { notice: "passwordReset" } });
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
        <p
          role="status"
          className="auth-status"
        >
          <LoaderCircle
            aria-hidden="true"
            className="auth-spinner"
          />
          Checking your reset link…
        </p>
      </div>
    );
  }

  if (linkState === "invalid") {
    return (
      <div>
        <AuthHeader />
        <section
          role="alert"
          className="auth-centered"
        >
          <div className="auth-status-icon auth-status-icon--error">
            <CircleAlert
              aria-hidden="true"
              size={28}
            />
          </div>
          <h1 className="auth-centered__heading">This link has expired or is invalid</h1>
          <p className="auth-centered__copy">
            Reset links work once and expire after an hour. Request a new one and use the newest
            email.
          </p>
          {linkError && <p className="auth-centered__details">Details: {linkError}</p>}
          <Link
            to="/login"
            search={{ view: "forgot" }}
            className={`${primaryButtonClass} auth-primary-button--spaced`}
          >
            Request a new link
          </Link>
          <Link
            to="/login"
            className="auth-standalone-link"
          >
            Back to sign in
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div>
      <AuthHeader />
      <form
        onSubmit={handleSubmit}
        aria-labelledby={`${ids}-heading`}
        className="auth-form"
      >
        <div>
          <h1
            id={`${ids}-heading`}
            className="auth-form__heading"
          >
            Choose a new password
          </h1>
          <p className="auth-form__copy">After saving, sign in with your new password.</p>
        </div>

        <FormError message={error} />

        <div className="auth-field">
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
          <p
            id={`${ids}-hint`}
            className="auth-hint"
          >
            At least {MIN_PASSWORD_LENGTH} characters.
          </p>
        </div>

        <div className="auth-field">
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

        <SubmitButton
          busy={isSubmitting}
          busyText="Saving…"
        >
          Save new password
        </SubmitButton>
      </form>
    </div>
  );
}
