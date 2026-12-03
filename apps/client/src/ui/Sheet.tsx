import type { StringKey } from "@azalea/content";
import { useEffect, type ReactNode } from "react";
import { t } from "../i18n";
import { lookUpFocused } from "../services";
import { Button, Panel } from "./controls";

/**
 * A screen over the world: one panel with a title and a way out. Esc closes
 * it, and so does the gamepad's B through the focus navigation. R looks up
 * the thing in focus (11.1).
 */
export function Sheet({
  title,
  onClose,
  closeLabel = "ui.hud.close",
  children,
}: {
  title: string;
  onClose: () => void;
  /** What the way out is called: a page inside a screen goes "Back". */
  closeLabel?: StringKey;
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

  return (
    // Centered with auto margins, not `items-center`: a panel taller than the
    // screen would otherwise lose its top above the scroll area.
    <main className="fixed inset-0 flex items-start justify-center overflow-y-auto p-3">
      <Panel className="w-full max-w-2xl sm:my-auto">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{title}</h1>
          <Button quiet autoFocus onClick={onClose}>
            {t(closeLabel)}
          </Button>
        </div>
        {children}
      </Panel>
    </main>
  );
}
