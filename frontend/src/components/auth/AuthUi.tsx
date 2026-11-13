import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useEffect, useRef, type InputHTMLAttributes, type ReactNode } from "react";

export const inputClass =
  "block h-12 w-full rounded-lg border border-gray-300 bg-white px-3 text-base text-gray-900 shadow-sm " +
  "placeholder:text-gray-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30 " +
  "aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus:ring-red-500/30 disabled:bg-gray-100";

export const primaryButtonClass =
  "flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 text-base font-semibold text-white shadow-sm " +
  "hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 " +
  "disabled:cursor-wait disabled:bg-blue-400";

export const linkButtonClass =
  "cursor-pointer font-medium text-blue-700 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function AuthHeader() {
  return (
    <header className="mb-6 flex flex-col items-center text-center">
      <img src="/bvoa-logo.png" alt="" className="h-16 w-16 object-contain" />
      <p className="mt-3 text-sm font-medium uppercase tracking-wide text-gray-500">BVoA Facility Management</p>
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
      className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-base text-red-800 focus:outline-none"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function SubmitButton({ busy, children, busyText }: { busy: boolean; children: ReactNode; busyText: string }) {
  return (
    <button type="submit" disabled={busy} aria-busy={busy} className={primaryButtonClass}>
      {busy && <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />}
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
    <div className="relative">
      <input id={id} type={visible ? "text" : "password"} className={`${inputClass} pr-12`} {...props} />
      <button
        type="button"
        onClick={onToggleVisible}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={id}
        className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-lg text-gray-500 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {visible ? <EyeOff aria-hidden="true" size={22} /> : <Eye aria-hidden="true" size={22} />}
      </button>
    </div>
  );
}

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block text-base font-medium text-gray-800">
      {children}
    </label>
  );
}
