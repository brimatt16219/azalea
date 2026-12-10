import { CHAR_GUIDE } from "@azalea/art";
import {
  DISTRICT_KINDS,
  WORKSHOPS,
  WORKSHOP_KINDS,
  balance,
  type StringKey,
} from "@azalea/content";
import { FACINGS, PLAYER_ACTIONS, codeOf } from "@azalea/protocol";
import { useState } from "react";
import { characterPose, type CharacterLook } from "../game/looks";
import { t } from "../i18n";
import { usePlay } from "../services";
import type { Wardrobe } from "../stores/play";
import { Button, TextField } from "./controls";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";
import { countsText, lineText } from "./workshop";

/**
 * Home screens of v0.4 stage E (docs/25-milestone-v0.4-spec.md, 11.1): the
 * sign, the mirror and the word filter (calls 26 and 27). The host cleans,
 * filters and checks everything sent from here.
 */

/** The dyes a character can wear, as the mirror lists them (5.10). */
export const DYE_LOOKS = ["red", "white", "yellow", "blue", "orange", "green"] as const;

/** A character standing and facing us, at 4x, in a look not yet worn. */
export function LookPreview({ look, scale = 4 }: { look: CharacterLook; scale?: number }) {
  const pose = characterPose(look, codeOf(FACINGS, "down"), codeOf(PLAYER_ACTIONS, "idle"), 0);
  return (
    <span className="relative block shrink-0" style={{ width: 16 * scale, height: 24 * scale }}>
      {[pose.body, pose.outfit, pose.hair].map((frame) => (
        <Sprite key={frame} id={frame} scale={scale} className="absolute top-0 left-0" />
      ))}
    </span>
  );
}

/** A sign (call 26): its two lines to read and write, and a way to blank it for the owner. */
export function SignScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const signLines = usePlay((state) => state.signLines);
  const writeSign = usePlay((state) => state.writeSign);
  const clearSign = usePlay((state) => state.clearSign);
  const owner = usePlay((state) => state.owner);
  const cell = panel?.kind === "sign" ? panel.cell : null;
  const [lines, setLines] = useState<string[]>(() => {
    const written = cell ? signLines(cell) : [];
    return Array.from({ length: balance.home.signLines }, (_, i) => written[i] ?? "");
  });
  if (!cell) return null;

  return (
    <Sheet title={t("ui.sign.title")} onClose={close}>
      <p className="mt-2 text-ink-2">{t("ui.sign.hint", { chars: balance.home.signChars })}</p>
      <div className="mt-2 flex flex-col gap-2">
        {lines.map((line, i) => (
          <TextField
            key={i}
            label={t("ui.sign.line", { n: i + 1 })}
            value={line}
            maxLength={balance.home.signChars}
            onChange={(value) => setLines(lines.map((one, j) => (j === i ? value : one)))}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          onClick={() => {
            writeSign(cell, lines);
            close();
          }}
        >
          {t("ui.sign.write")}
        </Button>
        {owner && (
          <Button
            quiet
            onClick={() => {
              clearSign(cell);
              close();
            }}
          >
            {t("ui.sign.clear")}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/** A look with no dye: the outfit shows its own colors again. */
const undyed = ({ skin, eyes, hair, outfit }: Wardrobe): Wardrobe => ({ skin, eyes, hair, outfit });

/** One row of choices on the mirror, a button for each. */
function Choices({
  heading,
  count,
  picked,
  label,
  onPick,
}: {
  heading: StringKey;
  count: number;
  picked: number;
  label: (index: number) => string;
  onPick: (index: number) => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span className="w-16 text-ink-2">{t(heading)}</span>
      {Array.from({ length: count }, (_, index) => (
        <Button key={index} quiet active={picked === index} onClick={() => onPick(index)}>
          {label(index)}
        </Button>
      ))}
    </div>
  );
}

/** The mirror (call 27): skin, eyes, hair, outfit and a dye, previewed before they are worn. */
export function MirrorScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const appearance = usePlay((state) => state.appearance);
  const wardrobe = usePlay((state) => state.wardrobe);
  // Thimble brings more hairs and outfits (5.1). Once met she lives here; the host checks her home.
  const tailor = usePlay((state) => "villager.thimble" in state.friendship);
  const rules = tailor ? { ...balance.wardrobe, ...balance.wardrobe.tailor } : balance.wardrobe;
  const [look, setLook] = useState<Wardrobe>(() => ({
    skin: appearance?.skin ?? 0,
    eyes: appearance?.eyes ?? 0,
    hair: Math.min(appearance?.hair ?? 0, rules.hairs - 1),
    outfit: Math.min(appearance?.outfit ?? 0, rules.outfits - 1),
    ...(appearance?.dye ? { dye: appearance.dye } : {}),
  }));
  if (panel?.kind !== "mirror") return null;
  const { cell } = panel;
  const dyeIndex = look.dye ? DYE_LOOKS.indexOf(look.dye as (typeof DYE_LOOKS)[number]) + 1 : 0;

  return (
    <Sheet title={t("ui.mirror.title")} onClose={close}>
      <div className="mt-3 flex flex-wrap items-start gap-4">
        <LookPreview look={look} />
        <div className="min-w-0 flex-1">
          <Choices
            heading="ui.mirror.skin"
            count={rules.skins}
            picked={look.skin}
            label={(i) => t(`ui.mirror.skin.${i}` as StringKey)}
            onPick={(skin) => setLook({ ...look, skin })}
          />
          <Choices
            heading="ui.mirror.eyes"
            count={rules.eyes}
            picked={look.eyes}
            label={(i) => t(`ui.mirror.eyes.${i}` as StringKey)}
            onPick={(eyes) => setLook({ ...look, eyes })}
          />
          <Choices
            heading="ui.bag.hair"
            count={rules.hairs}
            picked={look.hair}
            label={(i) => t(`ui.look.hair.${CHAR_GUIDE.hairStyles[i] ?? ""}` as StringKey)}
            onPick={(hair) => setLook({ ...look, hair })}
          />
          <Choices
            heading="ui.bag.outfit"
            count={rules.outfits}
            picked={look.dye ? -1 : look.outfit}
            label={(i) => t(`ui.look.outfit.${CHAR_GUIDE.outfits[i] ?? ""}` as StringKey)}
            onPick={(outfit) => setLook({ ...undyed(look), outfit })}
          />
          <Choices
            heading="ui.mirror.dye"
            count={DYE_LOOKS.length + 1}
            picked={dyeIndex}
            label={(i) =>
              t(
                i === 0
                  ? "ui.mirror.noDye"
                  : (`item.dye_${DYE_LOOKS[i - 1] ?? "red"}.name` as StringKey),
              )
            }
            onPick={(i) => {
              const dye = DYE_LOOKS[i - 1];
              setLook(dye ? { ...undyed(look), dye } : undyed(look));
            }}
          />
        </div>
      </div>
      <Button
        className="mt-4 w-full"
        onClick={() => {
          wardrobe(cell, look);
          close();
        }}
      >
        {t("ui.mirror.wear")}
      </Button>
    </Sheet>
  );
}

/** The word filter in the world's menu (call 26): the owner turns it, everyone else sees it. */
export function FilterSetting() {
  const filter = usePlay((state) => state.filter);
  const owner = usePlay((state) => state.owner);
  const setFilter = usePlay((state) => state.setFilter);
  return (
    <>
      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.filter")}</h2>
      <p className="text-sm opacity-80">
        {t(owner ? "ui.menu.filter.hint" : filter ? "ui.menu.filter.isOn" : "ui.menu.filter.isOff")}
      </p>
      {owner && (
        <div className="mt-2 flex gap-2">
          {([true, false] as const).map((on) => (
            <Button
              key={String(on)}
              quiet
              active={filter === on}
              className="flex-1"
              onClick={() => setFilter(on)}
            >
              {t(on ? "ui.menu.filter.on" : "ui.menu.filter.off")}
            </Button>
          ))}
        </div>
      )}
    </>
  );
}

/** A district banner (v0.8, 5.8): pick what kind of district it plants, and see how it stands. */
export function BannerScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const banner = usePlay((state) => state.banner);
  const districts = usePlay((state) => state.districts);
  const cell = panel?.kind === "banner" ? panel.cell : null;
  if (!cell) return null;
  const here = districts.find((one) => one.x === cell.x && one.y === cell.y && one.z === cell.z);
  const levels = balance.districts.levels;
  return (
    <Sheet title={t("ui.banner.title")} onClose={close}>
      {here && (
        <p className="mt-2 text-ink-2">
          {t(`district.${here.kind}.name` as StringKey)}:{" "}
          {here.level > 0
            ? t("ui.banner.points", { points: here.points, level: here.level })
            : t("ui.banner.forming", {
                points: here.points,
                left: (levels[0] ?? 0) - here.points,
              })}
        </p>
      )}
      <p className="mt-2 text-ink-2">{t("ui.banner.pick")}</p>
      <div className="mt-2 flex flex-col gap-2">
        {DISTRICT_KINDS.map((kind) => (
          <Button
            key={kind}
            quiet
            active={here?.kind === kind}
            onClick={() => {
              banner(cell, kind);
              close();
            }}
          >
            <span className="flex flex-col items-start">
              <span>{t(`district.${kind}.name` as StringKey)}</span>
              <span className="text-ink-2">{t(`district.${kind}.desc` as StringKey)}</span>
            </span>
          </Button>
        ))}
        {here && (
          <Button
            quiet
            onClick={() => {
              banner(cell, null);
              close();
            }}
          >
            {t("ui.banner.none")}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/** A workshop sign (v0.8, 5.7): its kind, its lines and yesterday's ledger. */
export function WorkshopScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const workshopSign = usePlay((state) => state.workshopSign);
  const workshopSigns = usePlay((state) => state.workshopSigns);
  const cell = panel?.kind === "workshop" ? panel.cell : null;
  if (!cell) return null;
  const shop = workshopSigns().find(
    (one) => one.cell.x === cell.x && one.cell.y === cell.y && one.cell.z === cell.z,
  )?.shop;
  const def = shop ? WORKSHOPS[shop.kind] : undefined;
  return (
    <Sheet title={t("ui.workshop.title")} onClose={close}>
      <p className="mt-2 text-ink-2">{t("ui.workshop.pick")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {WORKSHOP_KINDS.map((kind) => (
          <Button
            key={kind}
            quiet
            active={shop?.kind === kind}
            onClick={() => workshopSign(cell, kind)}
          >
            {t(`workshop.${kind}.name` as StringKey)}
          </Button>
        ))}
      </div>
      {def && (
        <>
          <p className="mt-3 text-ink-2">
            {t("ui.workshop.needs", {
              list: def.stations
                .map(
                  (one) =>
                    `${one.count} ${one.ids.map((id) => t(`${id}.name` as StringKey)).join(" / ")}`,
                )
                .join(", "),
            })}
          </p>
          <h3 className="mt-3 font-bold">{t("ui.workshop.lines")}</h3>
          <ul className="mt-1 flex flex-col gap-1">
            {def.lines.map((line) => (
              <li key={line.id} className={shop?.first === line.id ? "font-bold" : ""}>
                {lineText(line)}
              </li>
            ))}
          </ul>
          <h3 className="mt-3 font-bold">{t("ui.workshop.ledger")}</h3>
          {shop?.ledger ? (
            <>
              <p className="mt-1">
                {t("ui.workshop.made", { list: countsText(shop.ledger.made) })}
              </p>
              <p className="mt-1">
                {t("ui.workshop.used", { list: countsText(shop.ledger.used) })}
              </p>
            </>
          ) : (
            <p className="mt-1 text-ink-2">{t("ui.workshop.noLedger")}</p>
          )}
        </>
      )}
    </Sheet>
  );
}
