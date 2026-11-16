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
    <div className="space-y-1.5">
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
                If <Strong>{email}</Strong> has an account, we sent it a link to reset your password.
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
        <form onSubmit={handleReset} aria-labelledby={`${ids}-forgot-heading`} className="space-y-5">
          <div>
            <h1 id={`${ids}-forgot-heading`} className="text-2xl font-bold text-gray-900">
              Reset your password
            </h1>
            <p className="mt-1 text-base text-gray-600">
              Enter your work email and we'll send you a link to choose a new password.
            </p>
          </div>
          <FormError message={error} />
          {emailField}
          <SubmitButton busy={isSubmitting} busyText="Sending link…">
            Send reset link
          </SubmitButton>
          <p className="text-center text-base text-gray-600">
            Remembered it?{" "}
            <button type="button" onClick={() => switchTo("signIn")} className={linkButtonClass}>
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
        await navigate({ to: "/dashboard" });
      } else {
        const signedIn = await signUp(email, password);
        if (signedIn) {
          await navigate({ to: "/dashboard" });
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

      <div role="group" aria-label="Sign in or create an account" className="mb-6 grid grid-cols-2 rounded-lg bg-gray-100 p-1">
        {(["signIn", "signUp"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={mode === tab}
            onClick={() => switchTo(tab)}
            className={
              "min-h-11 cursor-pointer rounded-md text-base font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 " +
              (mode === tab ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900")
            }
          >
            {tab === "signIn" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form key={mode} aria-labelledby={`${ids}-heading`} onSubmit={handleSubmit} className="space-y-5">
        <div>
          <h1 id={`${ids}-heading`} className="text-2xl font-bold text-gray-900">
            {mode === "signIn" ? "Welcome back" : "Create your staff account"}
          </h1>
          <p className="mt-1 text-base text-gray-600">
            {mode === "signIn"
              ? "Sign in with your work email."
              : "An administrator will approve your account before you can see guest data."}
          </p>
        </div>

        {notice && !error && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-base text-green-800">
            <CircleCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
            <span>Your password was changed. Sign in with your new password.</span>
          </div>
        )}

        <FormError message={error} />

        {emailField}

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <FieldLabel htmlFor={`${ids}-password`}>Password</FieldLabel>
            {mode === "signIn" && (
              <button type="button" onClick={() => switchTo("forgot")} className={`${linkButtonClass} text-base`}>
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
            <p id={`${ids}-password-hint`} className="text-sm text-gray-600">
              At least {MIN_PASSWORD_LENGTH} characters.
            </p>
          )}
        </div>

        {mode === "signUp" && (
          <div className="space-y-1.5">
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

        <SubmitButton busy={isSubmitting} busyText={mode === "signIn" ? "Signing in…" : "Creating account…"}>
          {mode === "signIn" ? "Sign in" : "Create account"}
        </SubmitButton>

        <p className="text-center text-base text-gray-600">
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
  return <span className="font-medium break-all text-gray-900">{children}</span>;
}

function CheckEmail({ intro, steps, onBack }: { intro: ReactNode; steps: string[]; onBack: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <section role="status" aria-labelledby="check-email-heading" className="text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-green-700">
        <MailCheck aria-hidden="true" size={28} />
      </div>
      <h1
        id="check-email-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mt-4 text-2xl font-bold text-gray-900 focus:outline-none"
      >
        Check your email
      </h1>
      <p className="mt-2 text-base text-gray-600">{intro}</p>
      <ol className="mt-6 space-y-3 text-left text-base text-gray-700">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700"
            >
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onBack} className={`${primaryButtonClass} mt-8`}>
        Back to sign in
      </button>
    </section>
  );
}
