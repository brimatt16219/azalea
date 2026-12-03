import { useEffect, type ReactNode } from "react";
import { t } from "../i18n";
import { Button, Panel } from "./controls";

/**
 * A screen over the world: one panel with a title and a way out. Esc closes
 * it, and so does the gamepad's B through the focus navigation.
 */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <main className="fixed inset-0 flex items-start justify-center overflow-y-auto p-3 sm:items-center">
      <Panel className="w-full max-w-2xl">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{title}</h1>
          <Button quiet autoFocus onClick={onClose}>
            {t("ui.hud.close")}
          </Button>
        </div>
        {children}
      </Panel>
    </main>
  );
}
