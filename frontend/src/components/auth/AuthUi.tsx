import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useEffect, useRef, type InputHTMLAttributes, type ReactNode } from "react";
import "./auth.css";

export const inputClass = "auth-input";
export const primaryButtonClass = "auth-primary-button";
export const linkButtonClass = "auth-link-button";

export function AuthHeader() {
  return (
    <header className="auth-header">
      <img
        src="/bvoa-logo.png"
        alt=""
        className="auth-header__logo"
      />
      <p className="auth-header__product-name">BVoA Facility Management</p>
    </header>
  );
}

/** An error box that takes focus when it appears, so screen-reader and keyboard users hear it right away. */
export function FormError({ message }: { message: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  if (!message) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="auth-alert"
    >
      <CircleAlert
        aria-hidden="true"
        className="auth-alert__icon"
      />
      <span>{message}</span>
    </div>
  );
}

export function SubmitButton({
  busy,
  children,
  busyText,
}: {
  busy: boolean;
  children: ReactNode;
  busyText: string;
}) {
  return (
    <button
      type="submit"
      disabled={busy}
      aria-busy={busy}
      className={primaryButtonClass}
    >
      {busy && (
        <LoaderCircle
          aria-hidden="true"
          className="auth-spinner"
        />
      )}
      {busy ? busyText : children}
    </button>
  );
}

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & {
  id: string;
  visible: boolean;
  onToggleVisible: () => void;
};

/** A password input with a show/hide button inside it. */
export function PasswordInput({ id, visible, onToggleVisible, ...props }: PasswordInputProps) {
  return (
    <div className="auth-password">
      <input
        id={id}
        type={visible ? "text" : "password"}
        className={`${inputClass} auth-input--password`}
        {...props}
      />
      <button
        type="button"
        onClick={onToggleVisible}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={id}
        className="auth-password-toggle"
      >
        {visible ? (
          <EyeOff
            aria-hidden="true"
            size={22}
          />
        ) : (
          <Eye
            aria-hidden="true"
            size={22}
          />
        )}
      </button>
    </div>
  );
}

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="auth-label"
    >
      {children}
    </label>
  );
}
