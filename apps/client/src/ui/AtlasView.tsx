import { balance } from "@azalea/content";
import type { MapPin } from "@azalea/protocol";
import { useEffect, useState, useSyncExternalStore } from "react";
import { t } from "../i18n";
import type { WorldLink } from "../net/WorldLink";
import { usePlay } from "../services";
import { loadSeen, onSeen, seenZones } from "./atlasCache";
import { Button, TextField } from "./controls";
import { IslandMapView } from "./IslandMapView";
import { isShared, pinsOf, zoneName } from "./pins";
import { Sprite } from "./sprites";

/** A pin being written: a new one at a cell, or one already there. */
type Draft =
  | {
      kind: "new";
      zone: string;
      x: number;
      y: number;
      icon: number;
      label: string;
      shared: boolean;
    }
  | { kind: "edit"; id: string; icon: number; label: string };

/**
 * The atlas (v0.6, call 44, 5.10): the zone we are in, drawn live, and every
 * other zone this device has seen, from its picture; the world's pins and our
 * own over them. Picking a cell (a click, a tap) or "Pin where I stand" (any
 * device, a pad included) starts a pin; picking a pin edits it.
 */
export function AtlasView({ link }: { link: WorldLink }) {
  const pins = usePlay((state) => state.pins);
  const here = link.mirror.zoneId;
  const worldId = link.mirror.worldId;
  const [zone, setZone] = useState(here);
  const [zoom, setZoom] = useState<1 | 2>(1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const seen = useSyncExternalStore(onSeen, () => (worldId ? seenZones(worldId) : NONE));

  useEffect(() => {
    if (worldId) void loadSeen(worldId);
  }, [worldId]);

  const zones = [...new Set([here, ...seen.map((one) => one.zoneId)].filter(isZone))];
  const shown = zone ?? here;
  const image = shown !== here ? seen.find((one) => one.zoneId === shown) : undefined;
  const list = shown ? pinsOf(pins, shown) : [];
  const picked = draft?.kind === "edit" ? draft.id : null;

  const startAt = (cell: { x: number; y: number }) => {
    if (!shown) return;
    setDraft({ kind: "new", zone: shown, ...cell, icon: 0, label: "", shared: false });
  };
  const me = link.snapshot()?.players.find((one) => one.sessionId === link.sessionId);
  const save = () => {
    if (!draft) return;
    const label = draft.label.slice(0, balance.pins.label);
    link.send({
      type: "pin",
      payload: {
        seq: link.nextSeq(),
        op:
          draft.kind === "new"
            ? {
                kind: "add",
                shared: draft.shared,
                zone: draft.zone,
                x: draft.x,
                y: draft.y,
                icon: draft.icon,
                label,
              }
            : { kind: "edit", id: draft.id, icon: draft.icon, label },
      },
    });
    setDraft(null);
  };
  const remove = (pin: MapPin) => {
    link.send({
      type: "pin",
      payload: { seq: link.nextSeq(), op: { kind: "remove", id: pin.id } },
    });
    setDraft(null);
  };
  const edit = (pin: MapPin) =>
    setDraft({ kind: "edit", id: pin.id, icon: pin.icon, label: pin.label });

  return (
    <>
      {zones.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-2" role="tablist">
          {zones.map((one) => (
            <Button
              key={one}
              quiet
              role="tab"
              aria-selected={one === shown}
              active={one === shown}
              onClick={() => {
                setZone(one);
                setDraft(null);
              }}
            >
              {t(zoneName(one))}
            </Button>
          ))}
        </div>
      )}
      <p className="mt-2 text-sm text-ink-2">
        {t(image ? "ui.atlas.seen" : "ui.map.island")} {t("ui.atlas.hint")}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button quiet onClick={() => setZoom(zoom === 1 ? 2 : 1)}>
          {t(zoom === 1 ? "ui.atlas.zoomIn" : "ui.atlas.zoomOut")}
        </Button>
        {me && shown === here && (
          <Button quiet onClick={() => startAt({ x: Math.floor(me.x), y: Math.floor(me.y) })}>
            {t("ui.pins.here")}
          </Button>
        )}
      </div>
      <IslandMapView
        link={link}
        seen={image}
        zoom={zoom}
        pins={list}
        picked={picked}
        onPick={startAt}
        onPickPin={edit}
      />
      {draft && (
        <PinEditor
          draft={draft}
          onChange={setDraft}
          onSave={save}
          onCancel={() => setDraft(null)}
          onRemove={
            draft.kind === "edit"
              ? () => {
                  const pin = list.find((one) => one.id === draft.id);
                  if (pin) remove(pin);
                }
              : undefined
          }
        />
      )}
      {list.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1" aria-label={t("ui.pins.title")}>
          {list.map((pin) => (
            <li key={pin.id}>
              <Button
                quiet
                className="flex w-full items-center gap-2 text-left"
                onClick={() => edit(pin)}
              >
                <Sprite id={`ui.pin#${pin.icon}`} scale={2} />
                <span className="min-w-0 flex-1 truncate">{pin.label || t("ui.pins.unnamed")}</span>
                <span className="text-sm text-ink-2">
                  {t(isShared(pin) ? "ui.pins.shared" : "ui.pins.mine")}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const NONE: never[] = [];
const isZone = (zone: string | null): zone is string => zone !== null;

function PinEditor({
  draft,
  onChange,
  onSave,
  onCancel,
  onRemove,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
  onRemove?: (() => void) | undefined;
}) {
  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("ui.pins.icon")}>
        {Array.from({ length: balance.pins.icons }, (_, icon) => (
          <Button
            key={icon}
            quiet
            role="radio"
            aria-checked={draft.icon === icon}
            aria-label={t("ui.pins.iconN", { n: icon + 1 })}
            active={draft.icon === icon}
            className="!px-2"
            onClick={() => onChange({ ...draft, icon })}
          >
            <Sprite id={`ui.pin#${icon}`} scale={2} />
          </Button>
        ))}
      </div>
      <TextField
        label={t("ui.pins.label")}
        placeholder={t("ui.pins.label")}
        maxLength={balance.pins.label}
        value={draft.label}
        onChange={(label) => onChange({ ...draft, label })}
      />
      {draft.kind === "new" && (
        <Button
          quiet
          active={draft.shared}
          onClick={() => onChange({ ...draft, shared: !draft.shared })}
        >
          {t(draft.shared ? "ui.pins.sharedOn" : "ui.pins.sharedOff")}
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onSave}>{t("ui.pins.save")}</Button>
        {onRemove && (
          <Button quiet onClick={onRemove}>
            {t("ui.pins.remove")}
          </Button>
        )}
        <Button quiet onClick={onCancel}>
          {t("ui.pins.cancel")}
        </Button>
      </div>
    </div>
  );
}
