import { Minimap } from "./Minimap";
import { familiarSees } from "./golems";
import { balance, content, type StringKey } from "@azalea/content";
import { SIM_TICK_RATE } from "@azalea/sim";
import { lookups } from "../net/WorldMirror";
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { resolve } from "../input/bindings";
import { keyLabel } from "./controlLabels";
import { debugMode, usePlay, useWorldView } from "../services";
import { VoyageBar } from "./ChartScreen";
import { ActivityBar } from "./ActivityBar";
import { BuildBar, BuildToggle } from "./BuildBar";
import { ChatBubbles } from "./ChatBubbles";
import { chatText } from "./chatLine";
import { CraftGame } from "./CraftGame";
import { CartBar } from "./CartScreens";
import { FishingBar } from "./FishingBar";
import { objectiveLines, waitingClaims } from "./almanac";
import { Button } from "./controls";
import { Dawn, SkyClock, SleepLine } from "./DayScreens";
import { ItemSlot, itemName } from "./ItemSlot";
import { stackLabel } from "./quality";
import { Sprite, useUiScale } from "./sprites";
import { aspectSprite } from "./research";
import { constellationName } from "./stars";
import { Wallet } from "./Wallet";
import { Badge, RoundButton, TouchControls } from "./TouchControls";
import { downSecondsLeft, readyShare } from "./weapons";
import { hasDungeonMap } from "./dungeonNotes";
import { EddyBar } from "./EddyScreens";
import { CallingBadge, CompassDial } from "./CallingScreen";
import { FamiliarBadge } from "./GolemScreens";

const HOTBAR = balance.inventory.hotbarSlots;
/** Chat lines stay this long after the last one arrived. */
const CHAT_FADE_MS = 8000;

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

function Hotbar() {
  const inventory = usePlay((state) => state.inventory);
  const selected = usePlay((state) => state.selected);
  const select = usePlay((state) => state.select);
  const lookUp = usePlay((state) => state.lookUp);
  const scale = useUiScale();
  const chosen = useRef<HTMLDivElement>(null);
  const held = inventory[selected] ?? null;

  // On a narrow phone six slots show and the bar swipes (11.4). Keep the one in hand in view.
  useEffect(() => {
    chosen.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [selected]);

  return (
    <div className="flex flex-col items-center gap-1">
      {held && <p className={`${frame} px-2 text-sm`}>{stackLabel(held)}</p>}
      <div
        role="group"
        aria-label={t("ui.hud.hotbar")}
        className="pointer-events-auto flex max-w-[264px] snap-x overflow-x-auto [scrollbar-width:none] min-[480px]:max-w-none"
      >
        {Array.from({ length: HOTBAR }, (_, slot) => (
          <div key={slot} ref={slot === selected ? chosen : undefined} className="snap-start">
            <ItemSlot
              index={slot + 1}
              scale={scale}
              stack={inventory[slot] ?? null}
              chosen={slot === selected}
              onPick={() => select(slot)}
              onLookUp={lookUp}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The name of the place we just came into: home, or a floor of a dungeon (7.2). */
function PlaceBanner() {
  const place = usePlay((state) => state.place);
  if (!place) return null;
  return (
    <p role="status" className={`${frame} px-3 py-1 text-lg font-bold`}>
      {t(place.key)}
    </p>
  );
}

/** A clock that ticks while `on`, for bars and countdowns that move by themselves. */
function useNow(on: boolean, everyMs = 100): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [on, everyMs]);
  return now;
}

/** Our weapons by the hotbar, each with a bar that fills as it gets ready again (11.1). */
function WeaponBars() {
  const inDungeon = usePlay((state) => state.inDungeon);
  const weapons = usePlay((state) => state.weapons);
  const ready = usePlay((state) => state.weaponReady);
  const now = useNow(inDungeon);
  const held = weapons.flatMap((stack) => (stack ? [stack] : []));
  if (!inDungeon || held.length === 0) return null;
  return (
    <div className="flex gap-1" data-testid="weapon-bars">
      {held.map((stack, index) => {
        const id = lookups.item(stack.item)?.weapon ?? "";
        const share = readyShare(ready[id], now);
        return (
          <div key={index} className={`${frame} flex flex-col items-center px-1 pt-1`}>
            <Sprite id={stack.item} scale={1} />
            <div className="mt-0.5 mb-1 h-1 w-6 bg-ink-1">
              <div
                className={`h-full ${share >= 1 ? "bg-glow-1" : "bg-wood-3"}`}
                style={{ width: `${Math.round(share * 100)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Down in a fight (6.8, #184): the screen dims under a warm card with the
 * wait. It takes no input, so a friend's help, the chat and the menu all
 * still work, and it goes when we wake or are helped up.
 */
function DownScreen() {
  const down = usePlay((state) => state.down);
  const now = useNow(down !== null, 250);
  if (!down) return null;
  const left = downSecondsLeft(down, now);
  const share =
    down.totalMs > 0 ? Math.min(1, Math.max(0, 1 - (down.untilMs - now) / down.totalMs)) : 1;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink-1/45 p-4">
      <div
        role="status"
        className={`${frame} flex w-72 max-w-full flex-col items-center gap-1 px-4 py-3 text-center`}
      >
        <p className="text-lg">{t("ui.fight.downTitle")}</p>
        <p>{t("ui.fight.downSafe")}</p>
        <p className="text-2xl" aria-live="off">
          {t("ui.fight.downWake", { seconds: left })}
        </p>
        <div className="h-2 w-full bg-ink-1">
          <div className="h-full bg-glow-1" style={{ width: `${Math.round(share * 100)}%` }} />
        </div>
        <p className="text-sm">{t("ui.fight.downFriend")}</p>
      </div>
    </div>
  );
}

/** In a dungeon: the small keys of this floor, the Keeper's key and the map (6.9). */
function DungeonBar() {
  const dungeon = usePlay((state) => state.dungeon);
  const mapSight = usePlay((state) => familiarSees(state.familiar, "mapSight"));
  const floor = usePlay((state) => state.floor);
  const open = usePlay((state) => state.open);
  const inventory = usePlay((state) => state.inventory);
  if (!dungeon) return null;
  const def = lookups.dungeon(dungeon.dungeon);
  const floorId = floor !== null ? def?.floors[floor]?.id : undefined;
  const keys = floorId ? (dungeon.keys[floorId] ?? 0) : 0;
  return (
    <div className="pointer-events-auto flex items-center gap-2">
      <span className={`${frame} px-2 py-1 text-sm`}>{t("ui.dungeon.keys", { n: keys })}</span>
      {dungeon.keeperKey && (
        <span className={`${frame} px-2 py-1 text-sm`}>{t("ui.dungeon.keeperKey")}</span>
      )}
      {hasDungeonMap(dungeon, inventory, mapSight) && (
        <Button quiet onClick={() => open({ kind: "map" })}>
          {t("ui.map.title")}
        </Button>
      )}
    </div>
  );
}

/** Home under sail (5.11): where it heads and the morning it arrives. */
function HomeVoyageBar() {
  const voyage = usePlay((state) => state.skyChart.voyage);
  if (!voyage) return null;
  const region = content.regions.find((one) => one.id === voyage.to);
  return (
    <div
      role="status"
      className={`${frame} max-w-[16rem] px-2 py-0.5 text-sm`}
      data-testid="home-voyage"
    >
      {t("ui.helm.sailing", {
        region: region ? t(region.name as StringKey) : voyage.to,
        day: voyage.arriveDay,
      })}
    </div>
  );
}

/** What the bar counts while a timed game runs: pods, a derby's score, or rings (D-198). */
const HUNT_LINE: Partial<Record<string, StringKey>> = {
  seed_hunt: "ui.festival.hunt",
  derby: "ui.festival.derby",
  kite: "ui.festival.kite",
  trace: "ui.festival.trace",
  maze: "ui.festival.maze",
};

/**
 * Today's festival (5.14): its name and the next game with its hour, and
 * while a timed game runs (the seed hunt, the derby, the kite course), what
 * we have so far and the seconds left.
 */
function FestivalBar() {
  const festival = usePlay((state) => state.festival);
  const tick = usePlay((state) => state.tick);
  const mine = usePlay((state) => state.huntMine);
  const openContest = usePlay((state) => state.openContest);
  const def = content.festivals.find((one) => one.id === festival?.id);
  if (!festival || !def) return null;
  const name = t(def.name as StringKey);
  const hunt = festival.hunt;
  const next = def.games.find((_, i) => !festival.done.includes(i) && hunt?.game !== i);
  return (
    <div role="status" className={`${frame} flex max-w-[16rem] flex-col items-end px-2 py-0.5`}>
      <span className="font-bold">{name}</span>
      {hunt ? (
        <span className="text-sm tabular-nums" data-testid="hunt">
          {t(HUNT_LINE[def.games[hunt.game]?.kind ?? "seed_hunt"] ?? "ui.festival.hunt", {
            found: mine,
            sec: Math.max(0, Math.ceil((hunt.endsAtTick - tick) / SIM_TICK_RATE)),
          })}
        </span>
      ) : (
        next && (
          <span className="text-sm">
            {t("ui.festival.next", {
              name: t(`ui.festival.game.${next.kind}` as StringKey),
              hour: next.at,
            })}
          </span>
        )
      )}
      {hunt && def.games[hunt.game]?.kind === "trace" ? (
        <Button quiet onClick={openContest}>
          {t("ui.festival.traceNow")}
        </Button>
      ) : null}
    </div>
  );
}

/** The boss of the fight we are in: its name and how much is left of it (6.10). */
function BossBar() {
  const boss = usePlay((state) => state.boss);
  const openBossTrace = usePlay((state) => state.openBossTrace);
  const name = boss ? (lookups.creature(boss.def)?.name as StringKey | undefined) : undefined;
  if (!boss || !name) return null;
  const share = Math.round((100 * boss.health) / 255);
  return (
    <div className={`${frame} flex w-64 max-w-[80vw] flex-col gap-0.5 px-2 py-1`}>
      <span className="text-center font-bold">{t(name)}</span>
      <div
        role="progressbar"
        aria-label={t(name)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={share}
        className="h-2 bg-ink-1"
      >
        <div className="h-full bg-warm-2" style={{ width: `${share}%` }} />
      </div>
      {boss.strands && (
        <div
          className="flex items-center justify-center gap-1"
          aria-label={t("ui.boss.strands", {
            left: boss.strands.filter((one) => !one.undone).length,
          })}
          role="img"
        >
          {boss.strands.map((strand, i) => (
            <Sprite
              key={i}
              id={aspectSprite(strand.aspect)}
              scale={1}
              className={strand.undone ? "opacity-30" : ""}
            />
          ))}
        </div>
      )}
      {boss.sky && (
        // The Fallen Star's constellation, and a trace while it is open (D-370, D-371).
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
          <span>{t("ui.boss.sky", { name: constellationName(boss.sky.constellation) })}</span>
          {boss.sky.open && boss.sky.secondsLeft > 0 && (
            <Button
              onClick={() => {
                const open = boss.sky?.open;
                if (open) openBossTrace(Number(boss.id), open);
              }}
            >
              {t("ui.boss.trace", { name: constellationName(boss.sky.open) })}
            </Button>
          )}
        </div>
      )}
      {boss.shield && (
        <span className="text-center text-sm">
          {boss.shield.cut >= boss.shield.down
            ? t("ui.boss.open")
            : t("ui.boss.shielded", { cut: boss.shield.cut, down: boss.shield.down })}
        </span>
      )}
    </div>
  );
}

function Toasts() {
  const toasts = usePlay((state) => state.toasts);
  return (
    <ul aria-live="polite" className="flex flex-col items-center gap-1">
      {toasts.map((toast) => (
        <li key={toast.id} className={`${frame} flex items-center gap-2 px-2 py-0.5`}>
          {toast.item && <Sprite id={toast.item} scale={1} />}
          <span>
            {t(toast.key, toast.vars)}
            {toast.item && ` ${itemName(toast.item)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ChatLog() {
  const chat = usePlay((state) => state.chat);
  const chatAtMs = usePlay((state) => state.chatAtMs);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (chatAtMs === 0) return;
    setFresh(true);
    const timer = setTimeout(() => setFresh(false), CHAT_FADE_MS);
    return () => clearTimeout(timer);
  }, [chatAtMs]);
  if (!fresh) return null;
  return (
    <ul aria-live="polite" className="flex max-w-[70vw] flex-col items-start gap-1 sm:max-w-sm">
      {chat.slice(-4).map((line, i) => (
        <li
          key={`${line.ts}-${i}`}
          className={`${frame} px-2 py-0.5 text-sm break-words ${line.about ? "text-ink-2" : ""}`}
        >
          {chatText(line)}
        </li>
      ))}
    </ul>
  );
}

/**
 * Up to ten pinned quests on the left edge (issue 175), in a list that
 * scrolls when it is taller than a third of the screen, each with how far along it is
 * (11.1). The heading folds them away, and a quest opens its page.
 */
function Pins() {
  const book = usePlay((state) => state.quests);
  const folded = usePlay((state) => state.pinsFolded);
  const fold = usePlay((state) => state.foldPins);
  const open = usePlay((state) => state.open);
  const pinned = book.pins.flatMap((id) => lookups.quest(id) ?? []);
  if (pinned.length === 0) return null;
  return (
    <div className="pointer-events-auto flex max-w-[55vw] flex-col items-start gap-1 sm:max-w-xs">
      <button
        type="button"
        aria-expanded={!folded}
        className={`${frame} px-focus min-h-11 px-2 text-sm font-bold`}
        onClick={() => fold(!folded)}
      >
        {t("ui.hud.pins", { count: pinned.length })}
      </button>
      {!folded && (
        <div className="flex max-h-[34vh] flex-col items-start gap-1 overflow-y-auto">
          {pinned.map((quest) => (
            <button
              key={quest.id}
              type="button"
              className={`${frame} px-focus min-h-11 px-2 py-0.5 text-left text-sm`}
              onClick={() => open({ kind: "almanac", questId: quest.id })}
            >
              <span className="block font-bold break-words">{t(quest.name as StringKey)}</span>
              {objectiveLines(book, quest).map((line, index) => (
                <span key={index} className="block break-words">
                  {line.text}
                  {line.counted &&
                    ` ${t("ui.almanac.progress", { value: line.value, target: line.target })}`}
                </span>
              ))}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const PROMPT_GLYPH = {
  keyboard: "ui.glyph.mouse_right",
  touch: "ui.touch.icon.place",
  gamepad: "ui.glyph.pad.a",
} as const;

function PromptLine() {
  const prompt = usePlay((state) => state.prompt);
  const front = usePlay((state) => state.frontPrompt);
  const device = usePlay((state) => state.device);
  const bindings = usePlay((state) => state.bindings);
  // In bed there is nothing to use: moving gets up.
  const lying = usePlay((state) => state.lying);
  if (lying || (!prompt && !front)) return null;
  // The use key works the cell we face, the right button where the mouse is (issue 164).
  const key = resolve("key", bindings).get("secondary")?.[0];
  return (
    <>
      {prompt && (
        <p className={`${frame} flex items-center gap-2 px-2 py-0.5`}>
          <Sprite id={PROMPT_GLYPH[device]} scale={1} />
          {t(prompt.key as StringKey, prompt.vars)}
        </p>
      )}
      {front && device === "keyboard" && key && (
        <p className={`${frame} flex items-center gap-2 px-2 py-0.5`} data-testid="front-prompt">
          <span className="border border-current px-1 leading-none">{keyLabel(key)}</span>
          {t(front.key as StringKey, front.vars)}
        </p>
      )}
    </>
  );
}

/** A line about what is aimed at, whatever is in hand: "Resting until Spring" (6.4). */
function NoteLine() {
  const note = usePlay((state) => state.note);
  const lying = usePlay((state) => state.lying);
  if (!note || lying) return null;
  return (
    <p className={`${frame} mx-2 px-2 py-0.5 text-center`} data-testid="aim-note">
      {t(note.key as StringKey, note.vars)}
    </p>
  );
}

/** The layer of the cell aimed at, and how far up or down it is from the ground underfoot (11.2). */
function AimLine() {
  const aim = usePlay((state) => state.aim);
  const lying = usePlay((state) => state.lying);
  if (!aim || lying) return null;
  const key = aim.rise > 0 ? "ui.aim.up" : aim.rise < 0 ? "ui.aim.down" : "ui.aim.level";
  return (
    <p className={`${frame} px-2 py-0.5`} data-testid="aim-layer">
      {t(key, { layer: aim.layer, n: Math.abs(aim.rise) })}
    </p>
  );
}

/**
 * What sits over the world while playing (11.4): the hotbar and the name of
 * the thing in hand, what the use button would do, gains and refusals, the
 * bar of something being made, the last chat lines, the pinned quests, the
 * Almanac with the number of rewards waiting, and a way to the menu.
 * On a phone, the round buttons too.
 */
export function Hud() {
  const setMenuOpen = useWorldView((state) => state.setMenuOpen);
  const stats = useWorldView((state) => state.stats);
  const device = usePlay((state) => state.device);
  const playing = usePlay((state) => state.minigame !== null);
  const open = usePlay((state) => state.open);
  const waiting = usePlay((state) => waitingClaims(state.quests));

  return (
    <div className="pointer-events-none fixed inset-0 p-[max(0.5rem,env(safe-area-inset-top))] select-none">
      <ChatBubbles />
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col items-start gap-2">
          {debugMode && stats && (
            <p role="status" className={`${frame} px-2 py-1`}>
              {t("ui.world.stats", { ...stats })}
            </p>
          )}
          <Pins />
          <ChatLog />
        </div>
        {/* On a narrow screen the buttons wrap, so Menu is never pushed off it. */}
        <div className="flex min-w-0 flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            {device === "touch" && (
              <RoundButton
                label="ui.hud.almanac"
                title={waiting > 0 ? t("ui.hud.almanacWaiting", { count: waiting }) : undefined}
                badge={waiting}
                onPress={() => open({ kind: "almanac" })}
              >
                <Sprite id="ui.touch.icon.almanac" scale={2} />
              </RoundButton>
            )}
            {device !== "touch" && (
              <>
                <Button
                  quiet
                  aria-label={
                    waiting > 0 ? t("ui.hud.almanacWaiting", { count: waiting }) : undefined
                  }
                  className="pointer-events-auto relative"
                  onClick={() => open({ kind: "almanac" })}
                >
                  {t("ui.hud.almanac")}
                  {waiting > 0 && <Badge count={waiting} />}
                </Button>
                <Button
                  quiet
                  className="pointer-events-auto"
                  onClick={() => open({ kind: "chat" })}
                >
                  {t("ui.hud.chat")}
                </Button>
                <Wallet />
                <Button quiet className="pointer-events-auto" onClick={() => open({ kind: "bag" })}>
                  {t("ui.hud.bag")}
                </Button>
              </>
            )}
            <BuildToggle />
            <Button className="pointer-events-auto" onClick={() => setMenuOpen(true)}>
              {t("ui.world.menu")}
            </Button>
          </div>
          <SkyClock />
          <Minimap />
          <FestivalBar />
          <HomeVoyageBar />
          <DungeonBar />
          <EddyBar />
        </div>
      </div>
      <Dawn />

      <div className="absolute inset-x-0 top-44 flex flex-col items-center gap-1 sm:top-16">
        <BossBar />
        <PlaceBanner />
        <Toasts />
      </div>

      <DownScreen />

      {/* A craft minigame has its own button, and the world rests meanwhile. */}
      {device === "touch" && !playing && <TouchControls />}
      <BuildBar side />

      <div className="absolute inset-x-0 bottom-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-1">
        <SleepLine />
        <PlacingLine />
        <AssigningLine />
        <ServicePickLine />
        <GolemPickLine />
        <NoteLine />
        <div className="flex flex-wrap items-center justify-center gap-1">
          <AimLine />
          <PromptLine />
        </div>
        <ActivityBar />
        <FishingBar />
        <CartBar />
        <VoyageBar />
        <CraftGame />
        <BuildBar side={false} />
        <div className="flex flex-wrap items-end justify-center gap-1">
          <CompassDial />
          <CallingBadge />
          <FamiliarBadge />
          <WeaponBars />
        </div>
        <Hotbar />
      </div>
    </div>
  );
}

/** A project's site being placed (5.6): what it is, how to turn it, and a way out. */
function PlacingLine() {
  const placing = usePlay((state) => state.placing);
  const placeProject = usePlay((state) => state.placeProject);
  const moving = usePlay((state) => state.moving);
  const def = placing ? lookups.project(placing) : undefined;
  if (!def) return null;
  return (
    <div role="status" className={`${frame} flex items-center gap-2 px-2 py-1`}>
      <span>
        {t(moving ? "ui.hud.moving" : "ui.hud.placing", { name: t(def.name as StringKey) })}
      </span>
      <Button quiet className="pointer-events-auto" onClick={() => placeProject(null)}>
        {t("ui.hud.stopPlacing")}
      </Button>
    </div>
  );
}

/** A job being given (6.7): what to pick next in the world, and a way out. */
function AssigningLine() {
  const assigning = usePlay((state) => state.assigning);
  const assignJob = usePlay((state) => state.assignJob);
  const def = assigning ? lookups.villager(assigning.villager) : undefined;
  if (!assigning || !def) return null;
  const name = t(def.name as StringKey);
  return (
    <div role="status" className={`${frame} flex items-center gap-2 px-2 py-1`}>
      <span>
        {assigning.site
          ? t("ui.hud.jobChest", { name })
          : t(`ui.hud.jobSite.${assigning.kind}`, { name })}
      </span>
      <Button quiet className="pointer-events-auto" onClick={() => assignJob(null)}>
        {t("ui.hud.stopPlacing")}
      </Button>
    </div>
  );
}

/** A golem's flag or chest being picked in the world (v0.9, 11.1): what to aim at, and a way out. */
function GolemPickLine() {
  const pick = usePlay((state) => state.golemPick);
  const pickForGolem = usePlay((state) => state.pickForGolem);
  if (!pick) return null;
  return (
    <div role="status" className={`${frame} flex items-center gap-2 px-2 py-1`}>
      <span>{t(pick.list === "flags" ? "ui.hud.pickFlag" : "ui.hud.pickGolemChest")}</span>
      <Button quiet className="pointer-events-auto" onClick={() => pickForGolem(null)}>
        {t("ui.hud.stopPlacing")}
      </Button>
    </div>
  );
}

/** A cell being picked for a villager's service (5.17): what to aim at, and a way out. */
function ServicePickLine() {
  const pick = usePlay((state) => state.servicePick);
  const pickForService = usePlay((state) => state.pickForService);
  const def = pick ? lookups.villager(pick.villager) : undefined;
  if (!pick || !def) return null;
  const name = t(def.name as StringKey);
  return (
    <div role="status" className={`${frame} flex items-center gap-2 px-2 py-1`}>
      <span>{t(pick.kind === "soil" ? "ui.hud.pickField" : "ui.hud.pickChest", { name })}</span>
      <Button quiet className="pointer-events-auto" onClick={() => pickForService(null)}>
        {t("ui.hud.stopPlacing")}
      </Button>
    </div>
  );
}
