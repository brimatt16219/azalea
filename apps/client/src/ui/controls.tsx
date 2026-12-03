import type { StringKey } from "@azalea/content";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { t } from "../i18n";

/** A warm paper panel, the base surface for menus. */
export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-xl border-4 border-wood-2 bg-glow-3 p-5 text-ink-1 shadow-[0_6px_0_0_var(--color-wood-1)] ${className}`}
    >
      {children}
    </section>
  );
}

/** A full-window menu screen with one centered panel. Scrolls on short phones. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Panel className="w-full max-w-md">{children}</Panel>
    </main>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Shown as the pressed-in state for toggles. */
  active?: boolean;
  /** A quieter look for secondary actions. */
  quiet?: boolean;
}

/**
 * The one button style. At least 44px tall for touch, with a visible focus
 * ring for keyboard and gamepad. Nothing depends on hover.
 */
export function Button({
  active = false,
  quiet = false,
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  const tone = active
    ? "bg-wood-3 text-glow-3 translate-y-0.5 shadow-none"
    : quiet
      ? "bg-glow-3 text-ink-1 shadow-[0_4px_0_0_var(--color-wood-2)] active:translate-y-0.5 active:shadow-none"
      : "bg-wood-5 text-ink-1 shadow-[0_4px_0_0_var(--color-wood-2)] active:translate-y-0.5 active:shadow-none";
  return (
    <button
      type={type}
      aria-pressed={rest["aria-pressed"] ?? (active ? true : undefined)}
      className={`min-h-11 rounded-lg border-2 border-wood-2 px-4 py-2 text-base font-bold outline-none focus-visible:ring-4 focus-visible:ring-petal-3 disabled:opacity-60 ${tone} ${className}`}
      {...rest}
    />
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  /** Read by screen readers. The placeholder alone is not a label. */
  label: string;
  onChange: (value: string) => void;
}

/** The one text input style. 16px text so phones do not zoom in on focus. */
export function TextField({ label, onChange, className = "", ...rest }: TextFieldProps) {
  return (
    <input
      type="text"
      aria-label={label}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
      className={`min-h-11 w-full min-w-0 rounded-lg border-2 border-wood-2 bg-sky-4 px-3 py-2 text-base text-ink-1 outline-none placeholder:text-ink-3 focus-visible:ring-4 focus-visible:ring-petal-3 ${className}`}
      {...rest}
    />
  );
}

/** A message about something that went wrong. Announced to screen readers. */
export function Notice({ message }: { message: StringKey | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-4 rounded-lg border-2 border-petal-2 bg-petal-5 px-3 py-2">
      {t(message)}
    </p>
  );
}

/** A quiet "one moment" line. */
export function Waiting({ message = "ui.common.loading" }: { message?: StringKey }) {
  return (
    <p role="status" className="text-center text-lg">
      {t(message)}
    </p>
  );
}
