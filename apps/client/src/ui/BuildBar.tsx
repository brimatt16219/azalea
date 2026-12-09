import type { StringKey } from "@azalea/content";
import { t } from "../i18n";
import type { BuildTool, InputAction } from "../input/hub";
import { input, usePlay } from "../services";
import { Button } from "./controls";
import { Sprite } from "./sprites";
import { useTouchHand } from "./TouchControls";
import { carriesTool } from "./callings";

const TOOLS: readonly { tool: BuildTool; label: StringKey; icon: string }[] = [
  { tool: "single", label: "ui.build.single", icon: "ui.build.icon.single" },
  { tool: "line", label: "ui.build.line", icon: "ui.build.icon.line" },
  { tool: "rect", label: "ui.build.rect", icon: "ui.build.icon.rect" },
  { tool: "blueprint", label: "ui.build.blueprint", icon: "ui.build.icon.rect@blueprint" },
];

/** The trowel's swap, only while the trowel is carried (D-245). */
const SWAP = { tool: "swap" as const, label: "ui.build.swap" as const, icon: "item.trowel" };

const ACTIONS: readonly { action: InputAction; label: StringKey; icon: string }[] = [
  { action: { type: "undo" }, label: "ui.build.undo", icon: "ui.build.icon.undo" },
  { action: { type: "rotate" }, label: "ui.build.rotate", icon: "ui.build.icon.rotate" },
  { action: { type: "pickBlock" }, label: "ui.build.pick", icon: "ui.build.icon.pick" },
  { action: { type: "overlay" }, label: "ui.overlay.button", icon: "ui.build.icon.overlay" },
];

/** A square button with an icon, its name read out and shown on hover and focus alike. */
function IconButton({
  label,
  icon,
  active = false,
  onClick,
}: {
  label: string;
  icon: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      quiet={!active}
      active={active}
      aria-label={label}
      title={label}
      className="pointer-events-auto flex h-11 w-11 items-center justify-center !px-0 !py-0"
      onClick={onClick}
    >
      <Sprite id={icon} scale={2} />
    </Button>
  );
}

/** The build mode switch: a round button beside the others, or a plain one with a keyboard or pad. */
export function BuildToggle() {
  const on = usePlay((state) => state.build.on);
  const device = usePlay((state) => state.device);
  return (
    <Button
      quiet={!on}
      active={on}
      data-testid="build-toggle"
      className="pointer-events-auto flex items-center gap-1"
      onClick={() => input.press(device, { type: "buildMode" })}
    >
      <Sprite id="ui.build.icon.toggle" scale={device === "touch" ? 2 : 1} />
      {device !== "touch" && t("ui.build.toggle")}
      {device === "touch" && <span className="sr-only">{t("ui.build.toggle")}</span>}
    </Button>
  );
}

/**
 * The build toolbar over the hotbar (v0.3 spec, 11.2): one at a time, line
 * and rectangle, then take back, turn and pick. A stroke drawn by a finger
 * waits here for its tick. `side` is the copy on an edge of the screen, for touch.
 */
export function BuildBar({ side }: { side: boolean }) {
  const build = usePlay((state) => state.build);
  const device = usePlay((state) => state.device);
  const stroke = usePlay((state) => state.stroke);
  const held = usePlay((state) => state.blueprintHeld);
  const open = usePlay((state) => state.open);
  const hold = usePlay((state) => state.holdBlueprint);
  const hand = useTouchHand();
  const trowel = usePlay((state) => carriesTool(state.inventory, "trowel"));
  const tools = trowel ? [...TOOLS, SWAP] : TOOLS;
  // On a phone the round buttons hold a bottom corner: the tools stand on an edge instead, the
  // left one with two hands, the side of the thumb with one (12).
  const touch = device === "touch";
  const edge =
    hand === "right"
      ? "right-[max(0.5rem,env(safe-area-inset-right))] items-end"
      : "left-[max(0.5rem,env(safe-area-inset-left))] items-start";
  if (!build.on || touch !== side) return null;
  return (
    <div
      className={
        touch ? `absolute top-1/4 flex flex-col gap-2 ${edge}` : "flex flex-col items-center gap-1"
      }
      data-testid="build-bar"
    >
      <div
        role="toolbar"
        aria-label={t("ui.build.toolbar")}
        className={touch ? "grid grid-cols-2 gap-1" : "flex gap-1"}
      >
        {tools.map(({ tool, label, icon }) => (
          <IconButton
            key={tool}
            label={t(label)}
            icon={icon}
            active={build.tool === tool}
            onClick={() => input.setBuild({ tool })}
          />
        ))}
        {!touch && <span className="w-1" aria-hidden />}
        {ACTIONS.map(({ action, label, icon }) => (
          <IconButton
            key={label}
            label={
              action.type === "rotate"
                ? `${t(label)}: ${t(`ui.build.facing.${build.facing}`)}`
                : t(label)
            }
            icon={icon}
            onClick={() => input.press(device, action)}
          />
        ))}
      </div>
      {build.tool === "blueprint" && (
        <div className={`pointer-events-auto flex gap-2 ${touch ? "flex-col items-stretch" : ""}`}>
          <span className="self-center text-sm" data-testid="blueprint-hint">
            {held ? t("ui.blueprint.placing", { name: held.name }) : t("ui.blueprint.pickBox")}
          </span>
          <Button data-testid="blueprints-open" onClick={() => open({ kind: "blueprints" })}>
            {t("ui.blueprint.list")}
          </Button>
          {held && (
            <Button quiet onClick={() => hold(null)}>
              {t("ui.build.cancel")}
            </Button>
          )}
        </div>
      )}
      {stroke !== null && (
        <div className={`pointer-events-auto flex gap-2 ${touch ? "flex-col items-stretch" : ""}`}>
          <Button
            data-testid="stroke-confirm"
            onClick={() => input.press(device, { type: "strokeConfirm" })}
          >
            {t("ui.build.confirm", { count: stroke })}
          </Button>
          <Button quiet onClick={() => input.press(device, { type: "strokeCancel" })}>
            {t("ui.build.cancel")}
          </Button>
        </div>
      )}
    </div>
  );
}
