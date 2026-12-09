import type { StringKey } from "@azalea/content";
import { useEffect, useState, type ReactNode } from "react";
import { t } from "../i18n";
import { lookUpFocused } from "../services";
import { Button, Panel } from "./controls";
import { Wallet } from "./Wallet";

/**
 * How long a new screen ignores the pointer. A tap on a station opens its
 * screen as the finger goes down, and the click that follows the same tap
 * would otherwise press whatever button now sits under it.
 */
const SETTLE_MS = 250;

/**
 * A screen over the world: one panel with a title and a way out. Esc closes
 * it, and so does the gamepad's B through the focus navigation. R looks up
 * the thing in focus (11.1).
 */
export function Sheet({
  title,
  onClose,
  closeLabel = "ui.hud.close",
  wallet = false,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  /** What the way out is called: a page inside a screen goes "Back". */
  closeLabel?: StringKey;
  /** Shows the wallet in the header: screens that buy, sell or charge (issue #247). */
  wallet?: boolean;
  /** A screen that is mostly a map (the Almanac's graph) may use more of a large screen. */
  wide?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement;
      if (event.code === "KeyR" && !typing && !event.ctrlKey && !event.metaKey) lookUpFocused();
      if (event.code !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    // Centered with auto margins, not `items-center`: a panel taller than the
    // screen would otherwise lose its top above the scroll area.
    <main
      className={`fixed inset-0 flex items-start justify-center overflow-y-auto p-3 ${settled ? "" : "pointer-events-none"}`}
    >
      <Panel className={`w-full ${wide ? "max-w-6xl" : "max-w-2xl"} sm:my-auto`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{title}</h1>
          <div className="flex items-center gap-2">
            {wallet && <Wallet />}
            <Button quiet autoFocus onClick={onClose}>
              {t(closeLabel)}
            </Button>
          </div>
        </div>
        {children}
      </Panel>
    </main>
  );
}
