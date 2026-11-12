import { useNavigate } from "@tanstack/react-router";
import { CircleAlert, Eye, EyeOff, LoaderCircle, MailCheck } from "lucide-react";
import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { signIn, signUp } from "../services/auth";
import { authErrorMessage, MIN_PASSWORD_LENGTH, type AuthMode } from "./loginMessages";

type View = AuthMode | "checkEmail";

const inputClass =
  "block h-12 w-full rounded-lg border border-gray-300 bg-white px-3 text-base text-gray-900 shadow-sm " +
  "placeholder:text-gray-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30 " +
  "aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus:ring-red-500/30 disabled:bg-gray-100";

export default function LoginPage() {
  const navigate = useNavigate();
  const ids = useId();
  const [view, setView] = useState<View>("signIn");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

  const mode: AuthMode = view === "signUp" ? "signUp" : "signIn";

  // Move focus to the error so screen-reader and keyboard users hear it right away.
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const switchTo = (next: AuthMode) => {
    setView(next);
    setError(null);
    setMismatch(false);
    setShowPassword(false);
  };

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
      <header className="mb-6 flex flex-col items-center text-center">
        <img src="/bvoa-logo.png" alt="" className="h-16 w-16 object-contain" />
        <p className="mt-3 text-sm font-medium uppercase tracking-wide text-gray-500">
          BVoA Facility Management
        </p>
      </header>

      {view === "checkEmail" ? (
        <CheckEmail email={email} onBack={() => switchTo("signIn")} />
      ) : (
        <>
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

          <form
            key={mode}
            aria-labelledby={`${ids}-heading`}
            onSubmit={handleSubmit}
            className="space-y-5"
          >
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

            {error && (
              <div
                ref={errorRef}
                tabIndex={-1}
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-base text-red-800 focus:outline-none"
              >
                <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor={`${ids}-email`} className="block text-base font-medium text-gray-800">
                Email
              </label>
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
                autoFocus={email === ""}
                disabled={isSubmitting}
                placeholder="name@example.org"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={`${ids}-password`} className="block text-base font-medium text-gray-800">
                Password
              </label>
              <div className="relative">
                <input
                  id={`${ids}-password`}
                  type={showPassword ? "text" : "password"}
                  name="password"
                  required
                  minLength={mode === "signUp" ? MIN_PASSWORD_LENGTH : undefined}
                  autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                  autoFocus={email !== ""}
                  disabled={isSubmitting}
                  aria-describedby={mode === "signUp" ? `${ids}-password-hint` : undefined}
                  className={`${inputClass} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  aria-controls={`${ids}-password`}
                  className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-lg text-gray-500 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {showPassword ? <EyeOff aria-hidden="true" size={22} /> : <Eye aria-hidden="true" size={22} />}
                </button>
              </div>
              {mode === "signUp" && (
                <p id={`${ids}-password-hint`} className="text-sm text-gray-600">
                  At least {MIN_PASSWORD_LENGTH} characters.
                </p>
              )}
            </div>

            {mode === "signUp" && (
              <div className="space-y-1.5">
                <label htmlFor={`${ids}-confirm`} className="block text-base font-medium text-gray-800">
                  Confirm password
                </label>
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

            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 text-base font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:bg-blue-400"
            >
              {isSubmitting && <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />}
              {mode === "signIn"
                ? isSubmitting
                  ? "Signing in…"
                  : "Sign in"
                : isSubmitting
                  ? "Creating account…"
                  : "Create account"}
            </button>

            <p className="text-center text-base text-gray-600">
              {mode === "signIn" ? "New staff member? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => switchTo(mode === "signIn" ? "signUp" : "signIn")}
                className="cursor-pointer font-medium text-blue-700 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {mode === "signIn" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </form>
        </>
      )}
    </div>
  );
}

function CheckEmail({ email, onBack }: { email: string; onBack: () => void }) {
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
      <p className="mt-2 text-base text-gray-600">
        We sent a confirmation link to{" "}
        <span className="font-medium break-all text-gray-900">{email}</span>.
      </p>
      <ol className="mt-6 space-y-3 text-left text-base text-gray-700">
        <li className="flex gap-3">
          <StepNumber n={1} />
          <span>Open the email and click the confirmation link.</span>
        </li>
        <li className="flex gap-3">
          <StepNumber n={2} />
          <span>
            An administrator must approve your account. Until then you can sign in, but you won't see guest data.
          </span>
        </li>
      </ol>
      <button
        type="button"
        onClick={onBack}
        className="mt-8 h-12 w-full cursor-pointer rounded-lg bg-blue-600 text-base font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
      >
        Back to sign in
      </button>
    </section>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700"
    >
      {n}
    </span>
  );
}
