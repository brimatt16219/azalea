import type { ButtonHTMLAttributes, ReactNode } from "react";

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

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Shown as the pressed-in state for toggles. */
  active?: boolean;
}

/**
 * The one button style. At least 44px tall for touch, with a visible focus
 * ring for keyboard and gamepad. Nothing depends on hover.
 */
export function Button({ active = false, className = "", type = "button", ...rest }: ButtonProps) {
  const tone = active
    ? "bg-wood-3 text-glow-3 translate-y-0.5 shadow-none"
    : "bg-wood-5 text-ink-1 shadow-[0_4px_0_0_var(--color-wood-2)] active:translate-y-0.5 active:shadow-none";
  return (
    <button
      type={type}
      aria-pressed={rest["aria-pressed"] ?? (active ? true : undefined)}
      className={`min-h-11 rounded-lg border-2 border-wood-2 px-4 py-2 text-base font-bold outline-none focus-visible:ring-4 focus-visible:ring-petal-3 ${tone} ${className}`}
      {...rest}
    />
  );
}
