import { useNavigate, useSearch } from "@tanstack/react-router";
import { CircleCheck, MailCheck } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import {
  AuthHeader,
  FieldLabel,
  FormError,
  inputClass,
  linkButtonClass,
  PasswordInput,
  primaryButtonClass,
  SubmitButton,
} from "../components/auth/AuthUi";
import { sendPasswordReset, signIn, signUp } from "../services/auth";
import { clearSelectedFacility } from "../services/rpc";
import {
  authErrorMessage,
  MIN_PASSWORD_LENGTH,
  passwordResetErrorMessage,
  type AuthMode,
} from "./loginMessages";

type View = AuthMode | "forgot" | "checkEmail" | "resetSent";

/** /login?view=forgot opens the reset form; ?notice=passwordReset confirms a new password. */
export interface LoginSearch {
  view?: "forgot";
  notice?: "passwordReset";
}

export default function LoginPage() {
  const navigate = useNavigate();
  const ids = useId();
  const search: LoginSearch = useSearch({ strict: false });
  const [view, setView] = useState<View>(search.view === "forgot" ? "forgot" : "signIn");
  const [notice, setNotice] = useState(search.notice === "passwordReset");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const switchTo = (next: View) => {
    setView(next);
    setNotice(false);
    setError(null);
    setMismatch(false);
    setShowPassword(false);
  };

  const emailField = (
    <div className="auth-field">
      <FieldLabel htmlFor={`${ids}-email`}>Email</FieldLabel>
      <input
        id={`${ids}-email`}
        type="email"
        name="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        inputMode="email"
        autoFocus={email === "" || view === "forgot"}
        disabled={isSubmitting}
        placeholder="name@example.org"
        className={inputClass}
      />
    </div>
  );

  if (view === "checkEmail" || view === "resetSent") {
    const isReset = view === "resetSent";
    return (
      <div>
        <AuthHeader />
        <CheckEmail
          intro={
            isReset ? (
              <>
                If <Strong>{email}</Strong> has an account, we sent it a link to reset your
                password.
              </>
            ) : (
              <>
                We sent a confirmation link to <Strong>{email}</Strong>.
              </>
            )
          }
          steps={
            isReset
              ? [
                  "Open the email and click the reset link.",
                  "Choose a new password, then sign in with it.",
                ]
              : [
                  "Open the email and click the confirmation link.",
                  "An administrator must approve your account. Until then you can sign in, but you won't see guest data.",
                ]
          }
          onBack={() => switchTo("signIn")}
        />
      </div>
    );
  }

  if (view === "forgot") {
    const handleReset = async (e: SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      setError(null);
      setIsSubmitting(true);
      try {
        await sendPasswordReset(email);
        setView("resetSent");
      } catch (resetError) {
        setError(passwordResetErrorMessage(resetError));
      } finally {
        setIsSubmitting(false);
      }
    };

    return (
      <div>
        <AuthHeader />
        <form
          onSubmit={handleReset}
          aria-labelledby={`${ids}-forgot-heading`}
          className="auth-form"
        >
          <div>
            <h1
              id={`${ids}-forgot-heading`}
              className="auth-form__heading"
            >
              Reset your password
            </h1>
            <p className="auth-form__copy">
              Enter your work email and we'll send you a link to choose a new password.
            </p>
          </div>
          <FormError message={error} />
          {emailField}
          <SubmitButton
            busy={isSubmitting}
            busyText="Sending link…"
          >
            Send reset link
          </SubmitButton>
          <p className="auth-footer">
            Remembered it?{" "}
            <button
              type="button"
              onClick={() => switchTo("signIn")}
              className={linkButtonClass}
            >
              Back to sign in
            </button>
          </p>
        </form>
      </div>
    );
  }

  const mode: AuthMode = view;

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setMismatch(false);

    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");

    if (mode === "signUp") {
      const confirmPassword = String(form.get("confirmPassword") ?? "");
      if (password !== confirmPassword) {
        setMismatch(true);
        setError("Passwords do not match.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (mode === "signIn") {
        await signIn(email, password);
        clearSelectedFacility();
        await navigate({ to: "/select-facility" });
      } else {
        const signedIn = await signUp(email, password);
        if (signedIn) {
          clearSelectedFacility();
          await navigate({ to: "/select-facility" });
        } else {
          setView("checkEmail");
        }
      }
    } catch (submitError) {
      setError(authErrorMessage(mode, submitError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <AuthHeader />

      <div
        role="group"
        aria-label="Sign in or create an account"
        className="auth-mode-tabs"
      >
        {(["signIn", "signUp"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={mode === tab}
            onClick={() => switchTo(tab)}
            className={`auth-mode-tab${mode === tab ? " auth-mode-tab--active" : ""}`}
          >
            {tab === "signIn" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form
        key={mode}
        aria-labelledby={`${ids}-heading`}
        onSubmit={handleSubmit}
        className="auth-form"
      >
        <div>
          <h1
            id={`${ids}-heading`}
            className="auth-form__heading"
          >
            {mode === "signIn" ? "Welcome back" : "Create your staff account"}
          </h1>
          <p className="auth-form__copy">
            {mode === "signIn"
              ? "Sign in with your work email."
              : "An administrator will approve your account before you can see guest data."}
          </p>
        </div>

        {notice && !error && (
          <div
            role="status"
            className="auth-alert auth-alert--success"
          >
            <CircleCheck
              aria-hidden="true"
              className="auth-alert__icon"
            />
            <span>Your password was changed. Sign in with your new password.</span>
          </div>
        )}

        <FormError message={error} />

        {emailField}

        <div className="auth-field">
          <div className="auth-label-row">
            <FieldLabel htmlFor={`${ids}-password`}>Password</FieldLabel>
            {mode === "signIn" && (
              <button
                type="button"
                onClick={() => switchTo("forgot")}
                className={linkButtonClass}
              >
                Forgot password?
              </button>
            )}
          </div>
          <PasswordInput
            id={`${ids}-password`}
            name="password"
            visible={showPassword}
            onToggleVisible={() => setShowPassword((s) => !s)}
            required
            minLength={mode === "signUp" ? MIN_PASSWORD_LENGTH : undefined}
            autoComplete={mode === "signIn" ? "current-password" : "new-password"}
            autoFocus={email !== ""}
            disabled={isSubmitting}
            aria-describedby={mode === "signUp" ? `${ids}-password-hint` : undefined}
          />
          {mode === "signUp" && (
            <p
              id={`${ids}-password-hint`}
              className="auth-hint"
            >
              At least {MIN_PASSWORD_LENGTH} characters.
            </p>
          )}
        </div>

        {mode === "signUp" && (
          <div className="auth-field">
            <FieldLabel htmlFor={`${ids}-confirm`}>Confirm password</FieldLabel>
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
        )}

        <SubmitButton
          busy={isSubmitting}
          busyText={mode === "signIn" ? "Signing in…" : "Creating account…"}
        >
          {mode === "signIn" ? "Sign in" : "Create account"}
        </SubmitButton>

        <p className="auth-footer">
          {mode === "signIn" ? "New staff member? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => switchTo(mode === "signIn" ? "signUp" : "signIn")}
            className={linkButtonClass}
          >
            {mode === "signIn" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </form>
    </div>
  );
}

function Strong({ children }: { children: ReactNode }) {
  return <span className="auth-strong">{children}</span>;
}

function CheckEmail({
  intro,
  steps,
  onBack,
}: {
  intro: ReactNode;
  steps: string[];
  onBack: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <section
      role="status"
      aria-labelledby="check-email-heading"
      className="auth-centered"
    >
      <div className="auth-status-icon">
        <MailCheck
          aria-hidden="true"
          size={28}
        />
      </div>
      <h1
        id="check-email-heading"
        ref={headingRef}
        tabIndex={-1}
        className="auth-centered__heading"
      >
        Check your email
      </h1>
      <p className="auth-centered__copy">{intro}</p>
      <ol className="auth-steps">
        {steps.map((step, i) => (
          <li
            key={step}
            className="auth-step"
          >
            <span
              aria-hidden="true"
              className="auth-step__number"
            >
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onBack}
        className={`${primaryButtonClass} auth-primary-button--spaced`}
      >
        Back to sign in
      </button>
    </section>
  );
}
