import { balance, en, type StringKey } from "@azalea/content";
import type { DailyRequest, ItemStack } from "@azalea/protocol";
import { codeOf, FACINGS, PLAYER_ACTIONS } from "@azalea/protocol";
import { heartsFrom, openRequests, sceneLines, storySteps } from "../game/friends";
import { characterPose } from "../game/looks";
import { villagerLook } from "../game/villagers";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { objectiveTarget, objectiveText } from "./almanac";
import { bagOrder } from "./bagOrder";
import { Button } from "./controls";
import { salePrice } from "./crate";
import { servicesOf } from "./services";
import { ItemSlot, itemName } from "./ItemSlot";
import { CraftList, type TradeOffer } from "./CraftList";
import { tagName } from "./recipes";
import { Sheet } from "./Sheet";
import { Sprite } from "./sprites";

/** A villager's name and what they do, as one title. */
export function nameOf(villager: string): { name: string; role: string } {
  const def = lookups.villager(villager);
  if (!def) return { name: villager, role: "" };
  return { name: t(def.name as StringKey), role: t(def.role as StringKey) };
}

/** A villager's sprite, standing and facing us, at 4x (11.1, D-096). */
export function Portrait({ villager, scale = 4 }: { villager: string; scale?: number }) {
  const pose = characterPose(
    villagerLook(villager),
    codeOf(FACINGS, "down"),
    codeOf(PLAYER_ACTIONS, "idle"),
    0,
  );
  return (
    <span className="relative block shrink-0" style={{ width: 16 * scale, height: 24 * scale }}>
      {[pose.body, pose.outfit, pose.hair].map((frame) => (
        <Sprite key={frame} id={frame} scale={scale} className="absolute top-0 left-0" />
      ))}
    </span>
  );
}

/** A row of hearts, full up to the ones reached (5.2). */
export function HeartRow({ points, scale = 2 }: { points: number; scale?: number }) {
  const hearts = heartsFrom(points);
  const max = balance.villagers.hearts;
  return (
    <span
      role="img"
      aria-label={t("ui.talk.hearts", { hearts, max })}
      className="flex flex-wrap gap-px"
    >
      {Array.from({ length: max }, (_, i) => (
        <Sprite
          key={i}
          id={i < hearts ? "ui.mark.heart_full" : "ui.mark.heart_empty"}
          scale={scale}
        />
      ))}
    </span>
  );
}

/** A stack that can be handed to a villager: never a tool or something with charges (D-104). */
export function givable(stack: ItemStack | null | undefined): stack is ItemStack {
  if (!stack) return false;
  const inst = stack.inst;
  return !inst || "stars" in inst || "dish" in inst;
}

/** What a request asks for, as words: "3 Turnip", "2 any crop". */
export function requestText(request: DailyRequest): string {
  const name = "item" in request.ref ? itemName(request.ref.item) : tagName(request.ref.tag);
  return t(`ui.talk.request.${request.kind}`, { count: request.count, name });
}

/** What a villager said, their hearts, story and requests, and what their home lacks (11.1). */
export function TalkScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const trade = usePlay((state) => state.trade);
  const sellMenu = usePlay((state) => state.sellMenu);
  const openServices = usePlay((state) => state.openServices);
  const give = usePlay((state) => state.give);
  const claimChain = usePlay((state) => state.claimChain);
  const playScene = usePlay((state) => state.playScene);
  const requests = usePlay((state) => state.requests);
  const friendship = usePlay((state) => state.friendship);
  const held = usePlay((state) => state.inventory[state.selected]);
  if (panel?.kind !== "talk") return null;
  const { villager, line, missing, trades, gave, paid, chain } = panel.talk;
  const { name, role } = nameOf(villager);
  const said = Object.hasOwn(en, line) ? t(line as StringKey) : "";
  const asks = openRequests(requests, villager);
  const step = chain ? storySteps(villager).find((one) => one.id === chain.step) : undefined;
  const seen = friendship[villager]?.scenes ?? [];

  return (
    <Sheet title={role ? t("ui.talk.title", { name, role }) : name} onClose={close}>
      <div className="mt-1 flex items-end gap-3">
        <Portrait villager={villager} />
        <div className="min-w-0 flex-1">
          <HeartRow points={panel.talk.points} />
          <p className="px-frame mt-2 bg-sky-4 px-3 py-2 text-lg [--frame:var(--color-wood-4)]">
            {said}
          </p>
        </div>
      </div>
      {gave && (
        <p className="mt-2 flex items-center gap-2" role="status">
          <Sprite
            id={gave === "disliked" ? "ui.mark.heart_half" : "ui.mark.heart_full"}
            scale={2}
          />
          {gave === "request"
            ? t("ui.talk.gave.request", { pels: paid })
            : t(`ui.talk.gave.${gave}`, { name })}
        </p>
      )}
      {step && chain && (
        <div className="px-frame mt-3 bg-glow-3 px-3 py-2 [--frame:var(--color-wood-4)]">
          <p className="font-bold">{t("ui.talk.story", { name: t(step.name as StringKey) })}</p>
          <p className="text-sm">{t(step.text as StringKey)}</p>
          <ul className="mt-1 text-sm">
            {step.objectives.map((objective, i) => {
              const target = objectiveTarget(objective);
              const value = Math.min(chain.progress[i] ?? 0, target);
              const text = objectiveText(objective);
              return <li key={text}>{t("ui.talk.objective", { text, value, target })}</li>;
            })}
          </ul>
          {chain.ready && (
            <div className="mt-2 flex justify-end">
              <Button autoFocus onClick={claimChain}>
                {t("ui.talk.claim")}
              </Button>
            </div>
          )}
        </div>
      )}
      {asks.length > 0 && (
        <div className="mt-3">
          <p className="font-bold">{t("ui.talk.requests")}</p>
          <ul className="mt-1 flex flex-col gap-1">
            {asks.map((ask) => (
              <li
                key={`${ask.kind}.${JSON.stringify(ask.ref)}`}
                className="flex items-center gap-2"
              >
                {"item" in ask.ref && <Sprite id={ask.ref.item} scale={2} />}
                {requestText(ask)}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-ink-2">{t("ui.talk.requestHint")}</p>
        </div>
      )}
      {missing.length > 0 && (
        <>
          <p className="mt-3">{t("ui.talk.missing")}</p>
          <ul className="mt-1 list-inside list-disc">
            {missing.map((problem) => (
              <li key={problem}>{t(`ui.talk.room.${problem}`)}</li>
            ))}
          </ul>
        </>
      )}
      {seen.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink-2">{t("ui.talk.remember")}</span>
          {seen.map((scene, i) => (
            <Button key={scene} quiet onClick={() => playScene(scene)}>
              {t("ui.talk.memory", { n: i + 1 })}
            </Button>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {givable(held) && (
          <Button quiet onClick={give}>
            {t("ui.talk.give", { name: itemName(held.item) })}
          </Button>
        )}
      </div>
      {(trades.length > 0 || buyer(villager) || servicesOf(villager).length > 0) && (
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          {servicesOf(villager).length > 0 && (
            <Button quiet onClick={openServices}>
              {t("ui.talk.services")}
            </Button>
          )}
          {buyer(villager) && (
            <Button quiet onClick={sellMenu}>
              {t("ui.talk.sell")}
            </Button>
          )}
          {trades.length > 0 && (
            <Button autoFocus onClick={trade}>
              {t("ui.talk.trade")}
            </Button>
          )}
        </div>
      )}
    </Sheet>
  );
}

/**
 * A villager's trades: recipes at their station, each with a daily limit
 * (D-055), its price for us and the hearts it needs (6.4a). A trade above
 * our hearts shows, locked, so there is something to look forward to.
 */
export function TradeScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  if (panel?.kind !== "trade") return null;
  const { villager, trades, points } = panel.talk;
  const station = lookups.villager(villager)?.station ?? "";
  const offers = new Map<string, TradeOffer>(trades.map((one) => [one.recipeId, one]));

  return (
    <Sheet title={t("ui.trade.title", { name: nameOf(villager).name })} onClose={close} wallet>
      {trades.length === 0 ? (
        <p className="mt-2 text-ink-2">{t("ui.trade.none")}</p>
      ) : (
        <CraftList station={station} offers={offers} hearts={heartsFrom(points)} />
      )}
    </Sheet>
  );
}

/** A heart scene in the dialogue box (6.3, 11.1): its lines one at a time with Next. */
export function SceneScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const next = usePlay((state) => state.sceneNext);
  if (panel?.kind !== "scene") return null;
  const lines = sceneLines(panel.villager, panel.scene);
  const key = lines[panel.line];
  const said = key && Object.hasOwn(en, key) ? t(key as StringKey) : "";
  const last = panel.line + 1 >= lines.length;

  return (
    <Sheet title={nameOf(panel.villager).name} onClose={close}>
      <div className="mt-1 flex items-end gap-3">
        <Portrait villager={panel.villager} />
        <p
          className="px-frame min-w-0 flex-1 bg-sky-4 px-3 py-2 text-lg [--frame:var(--color-wood-4)]"
          aria-live="polite"
        >
          {said}
        </p>
      </div>
      <div className="mt-4 flex justify-end">
        <Button autoFocus onClick={next}>
          {last ? t("ui.scene.end") : t("ui.scene.next")}
        </Button>
      </div>
    </Sheet>
  );
}

/** True when a villager buys things from the bag (5.10). */
function buyer(villager: string): boolean {
  return lookups.villager(villager)?.buys !== undefined;
}

/** Whether a villager wants an item: by id or by tag. */
function wants(villager: string, item: string): boolean {
  const buys = lookups.villager(villager)?.buys;
  if (!buys) return false;
  const tags = lookups.item(item)?.tags ?? [];
  return buys.refs.some((ref) => ("item" in ref ? ref.item === item : tags.includes(ref.tag)));
}

/** Selling to a villager (5.10): what they want from the bag, one at a time, up to a few a day. */
export function SellScreen() {
  const panel = usePlay((state) => state.panel);
  const inventory = usePlay((state) => state.inventory);
  const close = usePlay((state) => state.close);
  const sellTo = usePlay((state) => state.sellTo);
  const trade = usePlay((state) => state.trade);
  if (panel?.kind !== "sell") return null;
  const { villager, buysLeft, trades } = panel.talk;
  const wanted = bagOrder(inventory.length).filter((slot) => {
    const stack = inventory[slot];
    return stack != null && wants(villager, stack.item) && salePrice(stack) !== undefined;
  });

  return (
    <Sheet title={t("ui.trade.title", { name: nameOf(villager).name })} onClose={close} wallet>
      <p className="mt-1" role="status">
        {buysLeft > 0 ? t("ui.sell.left", { count: buysLeft }) : t("ui.sell.full")}
      </p>
      {wanted.length === 0 ? (
        <p className="mt-2 text-ink-2">{t("ui.sell.nothing")}</p>
      ) : (
        <>
          <p className="mt-2 text-ink-2">{t("ui.sell.hint")}</p>
          <ul className="mt-2 flex flex-col gap-1">
            {wanted.map((slot) => {
              const stack = inventory[slot];
              if (!stack) return null;
              return (
                <li key={slot} className="flex items-center gap-2">
                  <ItemSlot
                    index={slot + 1}
                    scale={2}
                    stack={stack}
                    onPick={() => {
                      if (buysLeft > 0) sellTo(slot, 1);
                    }}
                  />
                  <span>{t("ui.sell.price", { pels: salePrice(stack) ?? 0 })}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {trades.length > 0 && (
        <div className="mt-4 flex justify-end">
          <Button quiet onClick={trade}>
            {t("ui.talk.buy")}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
