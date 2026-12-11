import { SPELL_COLORS, balance, glyphDef } from "@azalea/content";
import type { Cell } from "@azalea/protocol";
import { useState } from "react";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button, TextField } from "./controls";
import { itemName } from "./ItemSlot";
import {
  BLANK,
  LONGEST,
  addGlyph,
  draftNumbers,
  draftOf,
  glyphName,
  glyphText,
  holdersFor,
  learnedOf,
  removeGlyph,
  spellOf,
  type Draft,
} from "./spells";

/**
 * The Scribe's Table composer (docs/30-milestone-v0.9-spec.md 11.1, D-361):
 * the spells kept, and a draft built a glyph at a time. A form first, then
 * effects, each with the augments listed under it, so an augment always says
 * which effect it changes. Picking works the same with a finger, a mouse and
 * a pad's focus. The host checks every spell kept and every inscription.
 */
export function ScribePanel() {
  const spells = usePlay((state) => state.spells);
  const inventory = usePlay((state) => state.inventory);
  const keep = usePlay((state) => state.keepSpell);
  const forget = usePlay((state) => state.forgetSpell);
  const inscribe = usePlay((state) => state.inscribeSpell);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [place, setPlace] = useState<number | null>(null);
  const [under, setUnder] = useState<number | null>(null);
  const kept = spells.kept;
  const { cost, length } = draftNumbers(draft);
  const done = spellOf(draft);
  const free = kept.findIndex((one) => one === null);
  const target = place ?? (free >= 0 ? free : kept.length < balance.spells.kept ? kept.length : -1);
  const picked = place !== null ? kept[place] : undefined;

  const glyphButton = (id: string, onPick: () => void) => (
    <Button
      key={id}
      quiet
      title={glyphText(id)}
      aria-label={t("ui.spells.glyph", { name: glyphName(id), cost: glyphDef(id)?.cost ?? 0 })}
      onClick={onPick}
    >
      {t("ui.spells.glyph", { name: glyphName(id), cost: glyphDef(id)?.cost ?? 0 })}
    </Button>
  );

  return (
    <section
      aria-label={t("ui.spells.title")}
      className="mb-3 flex flex-col gap-2"
      data-testid="scribe"
    >
      <p className="text-sm">
        {t("ui.spells.aether", { aether: Math.floor(spells.aether), max: spells.max })}
      </p>
      {/* The spells kept, up to 8. */}
      <div role="group" aria-label={t("ui.spells.kept")} className="flex flex-wrap gap-1">
        {Array.from({ length: balance.spells.kept }, (_, index) => {
          const one = kept[index];
          return (
            <Button
              key={index}
              active={place === index}
              onClick={() => {
                setPlace(place === index ? null : index);
                if (one) setDraft(draftOf(one));
              }}
            >
              {one ? one.name : t("ui.spells.empty")}
            </Button>
          );
        })}
      </div>
      {picked && (
        <div className="flex flex-wrap gap-1">
          {holdersFor(inventory, picked).map(({ slot, item }) => (
            <Button key={slot} quiet onClick={() => place !== null && inscribe(place, slot)}>
              {t("ui.spells.inscribe", { name: itemName(item) })}
            </Button>
          ))}
          <Button
            quiet
            onClick={() => {
              if (place === null) return;
              forget(place);
              setPlace(null);
            }}
          >
            {t("ui.spells.forget")}
          </Button>
        </div>
      )}

      {/* The draft: its form, then each effect with its augments under it. */}
      <div className="px-frame flex flex-col gap-1 bg-sky-4 p-2 text-ink-1">
        <p className="text-xs text-ink-2">
          {t("ui.spells.numbers", { cost, length, most: LONGEST })}
        </p>
        <p className="text-sm">{draft.form ? glyphName(draft.form) : t("ui.spells.noForm")}</p>
        {draft.effects.map((effect, i) => (
          <div key={i} className="flex flex-wrap items-center gap-1 pl-2">
            <Button quiet active={under === i} onClick={() => setUnder(under === i ? null : i)}>
              {glyphName(effect.glyph)}
            </Button>
            {effect.augments.map((augment, j) => (
              <Button key={j} quiet onClick={() => setDraft(removeGlyph(draft, i, j))}>
                {t("ui.spells.augment", { name: glyphName(augment) })}
              </Button>
            ))}
            <Button
              quiet
              title={t("ui.spells.remove")}
              onClick={() => {
                setDraft(removeGlyph(draft, i));
                setUnder(null);
              }}
            >
              {t("ui.spells.removeEffect")}
            </Button>
          </div>
        ))}
      </div>

      {/* The glyphs learned, by kind. An augment goes under the effect picked. */}
      {(["form", "effect", "augment"] as const).map((kind) => {
        const learned = learnedOf(kind, spells.glyphs);
        if (learned.length === 0) return null;
        return (
          <div
            key={kind}
            role="group"
            aria-label={t(`ui.spells.${kind}s`)}
            className="flex flex-col gap-1"
          >
            <p className="text-xs text-ink-2">
              {kind === "augment" && under === null
                ? t("ui.spells.pickEffect")
                : t(`ui.spells.${kind}s`)}
            </p>
            <div className="flex flex-wrap gap-1">
              {learned.map((id) =>
                glyphButton(id, () => setDraft(addGlyph(draft, id, under ?? undefined))),
              )}
            </div>
          </div>
        );
      })}

      <TextField
        label={t("ui.spells.name")}
        placeholder={t("ui.spells.name")}
        maxLength={balance.spells.nameChars}
        value={draft.name}
        onChange={(name) => setDraft({ ...draft, name })}
      />
      <div role="group" aria-label={t("ui.spells.color")} className="flex flex-wrap gap-1">
        {SPELL_COLORS.map((color, index) => (
          <Button
            key={color}
            quiet
            active={draft.color === index}
            aria-label={t(`ui.spells.colors.${color}`)}
            onClick={() => setDraft({ ...draft, color: index })}
          >
            {t(`ui.spells.colors.${color}`)}
          </Button>
        ))}
      </div>
      <div className="flex gap-2">
        <Button
          disabled={!done || target < 0 || length > LONGEST}
          onClick={() => done && target >= 0 && keep(target, done)}
        >
          {t("ui.spells.keep")}
        </Button>
        <Button
          quiet
          onClick={() => {
            setDraft(BLANK);
            setUnder(null);
            setPlace(null);
          }}
        >
          {t("ui.spells.clear")}
        </Button>
      </div>
    </section>
  );
}

/** A spell turret's timer, set from its screen (D-361): its signal alone, or every so many seconds. */
const TIMERS = [0, 2, 5, 10, 20, 30, 60] as const;

export function TurretPanel({ cell }: { cell: Cell }) {
  const piece = usePlay((state) => state.pieceState);
  const setTurret = usePlay((state) => state.setTurret);
  const every = piece?.turret ?? 0;
  return (
    <section
      aria-label={t("ui.turret.title")}
      className="mt-3 flex flex-col gap-1"
      data-testid="turret"
    >
      <p className="text-xs text-ink-2">
        {every ? t("ui.turret.every", { sec: every }) : t("ui.turret.signal")}
      </p>
      <div role="group" aria-label={t("ui.turret.timer")} className="flex flex-wrap gap-1">
        {TIMERS.map((sec) => (
          <Button key={sec} quiet active={every === sec} onClick={() => setTurret(cell, sec)}>
            {sec ? t("ui.turret.sec", { sec }) : t("ui.turret.off")}
          </Button>
        ))}
      </div>
    </section>
  );
}

/** The Aether beside the hearts (11.1): shown once a glyph is learned. */
export function AetherBar() {
  const spells = usePlay((state) => state.spells);
  if (spells.glyphs.length === 0 || spells.max <= 0) return null;
  const share = Math.round((Math.min(spells.aether, spells.max) / spells.max) * 100);
  return (
    <div
      role="progressbar"
      aria-label={t("ui.hud.aether", { aether: Math.floor(spells.aether), max: spells.max })}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={share}
      data-testid="aether"
      className="h-2 w-12 bg-ink-1"
    >
      <div className="h-full bg-water-3" style={{ width: `${share}%` }} />
    </div>
  );
}
