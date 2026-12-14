import { balance, type StringKey } from "@azalea/content";
import { FamiliarPicker } from "./GolemScreens";
import { useEffect, useState } from "react";
import { t } from "../i18n";
import { input, usePlay, useWorldView } from "../services";
import { Meter } from "./AlmanacScreen";
import { Button } from "./controls";
import { itemName } from "./ItemSlot";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";
import { RoundButton } from "./TouchControls";
import {
  activeCalling,
  callingRows,
  compassNeedle,
  type CallingRow,
  type Needle,
} from "./callings";
import { keyLabel, padLabel } from "./controlLabels";
import { resolve } from "../input/bindings";

const card = "px-frame flex flex-col gap-1 bg-sky-4 px-3 py-2 [--frame:var(--color-wood-4)]";
const frame = "px-frame [--frame:var(--color-wood-4)]";

/** What a rank opens, struck through until it is reached. */
function Opens({ rank, open, children }: { rank: number; open: boolean; children: string }) {
  return (
    <li className={`text-sm ${open ? "" : "text-ink-2"}`}>
      <span className="tabular-nums">{t("ui.calling.atRank", { rank })}</span> {children}
    </li>
  );
}

/** One calling: its rank and bar, and, opened, its tool, perks, capstone and weapons. */
function CallingCard({
  row,
  shown,
  onShow,
}: {
  row: CallingRow;
  shown: boolean;
  onShow: () => void;
}) {
  const choose = usePlay((state) => state.chooseCalling);
  const { def } = row;
  const top = row.rank >= balance.callings.maxRank;
  return (
    <li className={card} data-testid={`calling-${def.id}`}>
      <div className="flex items-center gap-2">
        <Sprite id={def.icon} scale={2} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap justify-between gap-x-2">
            <span className="font-bold">{t(def.name as StringKey)}</span>
            <span className="text-sm">
              {row.active
                ? t("ui.calling.active")
                : row.rank === 0
                  ? t("ui.calling.untried")
                  : t("ui.calling.rank", { rank: row.rank })}
            </span>
          </p>
          {row.rank > 0 && (
            <>
              <Meter value={top ? 1 : row.xp} target={top ? 1 : row.next} />
              <p className="text-sm text-ink-2 tabular-nums">
                {top
                  ? t("ui.calling.top", { title: t(def.title as StringKey) })
                  : t("ui.calling.xp", { rank: row.rank, xp: Math.floor(row.xp), next: row.next })}
              </p>
            </>
          )}
        </div>
      </div>
      <p className="text-sm">{t(def.description as StringKey)}</p>
      {shown && (
        <ul className="flex flex-col gap-0.5" data-testid="calling-details">
          <li className="flex items-center gap-1 text-sm">
            <Sprite id={def.tool} scale={1} />
            {t("ui.calling.tool", { name: itemName(def.tool) })}
          </li>
          {row.perks.map((perk) => (
            <Opens key={perk.name} rank={perk.rank} open={perk.open}>
              {t(perk.name as StringKey)}
            </Opens>
          ))}
          <Opens rank={balance.callings.capstoneRank} open={row.capstoneOpen}>
            {`${t(def.capstone.name as StringKey)}: ${t(def.capstone.text as StringKey)}`}
          </Opens>
          {row.weapons.map((weapon) => (
            <Opens key={weapon.item} rank={weapon.rank} open={weapon.open}>
              {t("ui.calling.weapon", { name: itemName(weapon.item) })}
            </Opens>
          ))}
          <Opens rank={balance.callings.maxRank} open={top}>
            {t("ui.calling.title", { title: t(def.title as StringKey) })}
          </Opens>
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button quiet onClick={onShow} aria-expanded={shown}>
          {t(shown ? "ui.calling.less" : "ui.calling.more")}
        </Button>
        {!row.active && (
          <Button onClick={() => choose(def.id)}>
            {t(row.rank === 0 ? "ui.calling.take" : "ui.calling.choose")}
          </Button>
        )}
      </div>
    </li>
  );
}

/**
 * A Calling Stone (v0.7, 11.1): the eight callings with their rank, XP bar,
 * tool, perks, capstone and weapons, and Choose. Switching is always free and
 * keeps every rank (D-231). A card opens to show what each rank brings, so
 * the list fits a phone held upright.
 */
export function CallingScreen() {
  const close = usePlay((state) => state.close);
  const callings = usePlay((state) => state.callings);
  const rows = callingRows(callings);
  const [shown, setShown] = useState<string | null>(callings.active);
  return (
    <Sheet title={t("te.calling_stone.name")} onClose={close}>
      <p className="mt-2 text-sm text-ink-2">{t("ui.calling.text")}</p>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((row) => (
          <CallingCard
            key={row.def.id}
            row={row}
            shown={shown === row.def.id}
            onShow={() => setShown(shown === row.def.id ? null : row.def.id)}
          />
        ))}
      </ul>
      <FamiliarPicker />
    </Sheet>
  );
}

/**
 * The active calling on the HUD (11.1): its icon and rank, glowing when its
 * capstone is ready, with the capstone as a button (C on a keyboard, the
 * bag's button held on a pad, a round button on touch).
 */
export function CallingBadge() {
  const callings = usePlay((state) => state.callings);
  const device = usePlay((state) => state.device);
  const bindings = usePlay((state) => state.bindings);
  const active = activeCalling(callings);
  if (!active) return null;
  const { def, rank } = active;
  const ready = rank.capstoneReady;
  const name = t(def.capstone.name as StringKey);
  const use = () => input.press(device, { type: "capstone" });
  const key = resolve("key", bindings).get("capstone")?.[0];
  // On a pad the capstone is the bag's button held, unless it was given a button of its own.
  const pad = resolve("pad", bindings);
  const button = pad.get("capstone")?.[0];
  const bag = pad.get("openBag")?.[0];
  return (
    <div className="flex items-center gap-1" data-testid="calling-badge">
      <span
        className={`${frame} flex items-center gap-1 px-1 py-0.5 ${ready ? "bg-glow-1 motion-safe:animate-pulse" : "bg-glow-3"}`}
        title={t(def.name as StringKey)}
      >
        <Sprite id={def.icon} scale={1} />
        <span className="text-sm tabular-nums">{rank.rank}</span>
        <span className="sr-only">{t(def.name as StringKey)}</span>
      </span>
      {ready && device === "touch" && (
        <RoundButton label="ui.calling.capstone" title={name} onPress={use}>
          <Sprite id={def.icon} scale={2} />
        </RoundButton>
      )}
      {ready && device !== "touch" && (
        <Button quiet className="pointer-events-auto" onClick={use} data-testid="capstone-button">
          {device === "keyboard" && key && (
            <span className="mr-1 border border-current px-1 leading-none">{keyLabel(key)}</span>
          )}
          {device === "gamepad" && (button ?? bag)
            ? t(button ? "ui.calling.capstoneButton" : "ui.calling.capstonePad", {
                name,
                button: padLabel(button ?? bag ?? ""),
              })
            : name}
        </Button>
      )}
    </div>
  );
}

/** The needle's dot, in pixels from the middle of a dial 32 across. */
const NEEDLE_REACH = 13;

/**
 * The Wayfarer's compass on the HUD (D-247): while the host names something
 * left to find on this island, the compass with a dot on its rim the way it
 * lies (eight ways, as the view is turned) and how many tiles off.
 */
export function CompassDial() {
  const link = useWorldView((state) => state.link);
  const [needle, setNeedle] = useState<Needle | null>(null);
  useEffect(() => {
    if (!link) return;
    const read = () => {
      const target = link.mirror.compass;
      const me = link.snapshot()?.players.find((one) => one.sessionId === link.sessionId);
      const next = target && me ? compassNeedle(me, target) : null;
      setNeedle((was) =>
        was?.dx === next?.dx && was?.dy === next?.dy && was?.tiles === next?.tiles ? was : next,
      );
    };
    read();
    const timer = setInterval(read, 250);
    const off = link.mirror.onChange((change) => {
      if (change.kind === "compass") read();
    });
    return () => {
      clearInterval(timer);
      off();
    };
  }, [link]);
  if (!needle) return null;
  const here = needle.tiles === 0;
  const label = here ? t("ui.compass.here") : t("ui.compass.away", { tiles: needle.tiles });
  return (
    <div
      className={`${frame} flex items-center gap-1 bg-glow-3 px-1 py-0.5`}
      data-testid="compass-dial"
      role="status"
    >
      <span className="relative block h-8 w-8">
        <Sprite id="item.compass" scale={2} />
        {!here && (
          <span
            aria-hidden
            className="absolute block h-1 w-1 bg-glow-1"
            style={{
              left: 16 + needle.dx * NEEDLE_REACH - 2,
              top: 16 + needle.dy * NEEDLE_REACH - 2,
            }}
          />
        )}
      </span>
      <span className="text-sm tabular-nums">{label}</span>
    </div>
  );
}
