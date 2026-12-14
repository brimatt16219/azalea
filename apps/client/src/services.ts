import {
  PROTOCOL_VERSION,
  type BugCategory,
  type BugReportRequest,
  type ClientMessage,
} from "@azalea/protocol";
import { blockAt, cellKey } from "@azalea/sim";
import { useStore } from "zustand";
import { errorLog } from "./bugReports/consoleErrors";
import { collectContext } from "./bugReports/context";
import { createBugQueue, type SendOutcome } from "./bugReports/queue";
import { gameBus } from "./bus";
import { lastSentryEventId } from "./monitoring";
import { shell } from "./platform/shell";
import { readConfig } from "./config";
import { createApi } from "./net/api";
import { createSupabaseAuth } from "./net/auth";
import { keepAwake, onBackButton } from "./platform/native";
import { t } from "./i18n";
import { createDevAuth } from "./net/devAuth";
import { createColyseusConnection } from "./net/ColyseusConnection";
import { createInputHub, FACINGS, type Device } from "./input/hub";
import { lookups } from "./net/WorldMirror";
import { hotbarSlotOf } from "./game/buildMode";
import { createLobbyStore, type LobbyState } from "./stores/lobby";
import { createPlayStore, type PlayState } from "./stores/play";
import { createSessionStore, type SessionState } from "./stores/session";
import { createWorldViewStore, type WorldViewState } from "./stores/worldView";
import { createWorldsStore, type WorldsState } from "./stores/worlds";
import { openIdbKv } from "./local/idbKv";
import { createLocalConnection } from "./local/LocalWorkerConnection";
import { plateConstellation } from "./game/starwatchLooks";
import {
  createLocalWorldsStore,
  localProfile,
  localSeedOf,
  type LocalWorldsState,
} from "./local/localWorlds";

/** The real services, wired once. Tests build the stores with fakes instead. */
export const config = readConfig(import.meta.env);
const auth = config.devAuth ? createDevAuth(config.serverUrl) : createSupabaseAuth(config);
const api = createApi({ baseUrl: config.serverUrl, getAccessToken: () => auth.getAccessToken() });

const sessionStore = createSessionStore({ auth, api });
const worldsStore = createWorldsStore(api);
/** Offline worlds live in this device's IndexedDB (call 47). */
const localKv = openIdbKv();
const offlineProfile = () =>
  localProfile(sessionStore.getState().me?.displayName ?? t("ui.local.traveler"));
const localWorldsStore = createLocalWorldsStore({ kv: localKv, api, profile: offlineProfile });
const lobbyStore = createLobbyStore({
  api,
  connection: createColyseusConnection(config.serverUrl),
  local: createLocalConnection({
    profile: offlineProfile,
    seedOf: (worldId) => localSeedOf(localKv, worldId),
  }),
});

/**
 * Bug reports (issue 241, D-300). Reports that cannot go now (offline, signed
 * out in an offline world, the server down) wait in their own IndexedDB and
 * go at start, when the device comes back online, and on sign-in.
 */
const bugQueue = createBugQueue({
  kv: openIdbKv("azalea-bugs"),
  send: (report) => api.sendBugReport(report),
});
void bugQueue.flush().catch(() => undefined);
globalThis.addEventListener?.("online", () => void bugQueue.flush().catch(() => undefined));
sessionStore.subscribe(({ me }, before) => {
  if (me && !before.me) void bugQueue.flush().catch(() => undefined);
});

declare const __RELEASE__: string | undefined;
const RELEASE = typeof __RELEASE__ === "string" ? __RELEASE__ : "dev";

/** A bug report with its context gathered now. `world` is the world it was written in, if any. */
export async function sendBugReport(
  text: string,
  category: BugCategory,
  world: { id: string; local: boolean } | null,
  screenshot: string | null,
): Promise<SendOutcome> {
  const link = worldViewStore.getState().link;
  const snapshot = world ? link?.snapshot() : null;
  const self = snapshot?.players.find((player) => player.sessionId === link?.sessionId);
  const context = collectContext({
    release: RELEASE,
    protocolVersion: PROTOCOL_VERSION,
    platform: shell,
    userAgent: globalThis.navigator?.userAgent,
    screen: {
      width: globalThis.innerWidth ?? 0,
      height: globalThis.innerHeight ?? 0,
      ratio: globalThis.devicePixelRatio ?? 1,
    },
    device: play().device,
    world: world
      ? {
          ...world,
          zoneId: link?.mirror.zoneId,
          position: self ? { x: self.x, y: self.y } : null,
          day: snapshot?.sky.day,
          // The sky counts from 6:00. A report says the time of day.
          minute: snapshot ? (360 + snapshot.sky.minute) % 1440 : undefined,
        }
      : undefined,
    errors: errorLog.recent(),
    sentryEventId: lastSentryEventId(),
    now: new Date(),
  });
  const report: BugReportRequest = {
    text: text.trim(),
    category,
    context,
    ...(screenshot ? { screenshot } : {}),
  };
  return bugQueue.submit(report).catch((): SendOutcome => "failed");
}

/** How many reports wait on this device. */
export function pendingBugReports(): Promise<number> {
  return bugQueue.pending().catch(() => 0);
}

/** The world as it is now, as a bug report's screenshot, or null when there is none. */
export function captureBugShot(): Promise<string | null> {
  if (!worldViewStore.getState().link) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      stop();
      resolve(null);
    }, 3000);
    const stop = gameBus.on("world:bugShot", ({ png }) => {
      clearTimeout(timer);
      stop();
      resolve(png);
    });
    gameBus.emit("ui:bugShot", {});
  });
}

/** What the UI asks the game layer to draw. The game layer listens to it in main.tsx. */
export const worldViewStore = createWorldViewStore();
gameBus.on("world:stats", (stats) => worldViewStore.getState().setStats(stats));

/** A phone or tablet starts with the touch buttons showing. Any other device used takes over. */
const firstDevice: Device = globalThis.matchMedia?.("(pointer: coarse)").matches
  ? "touch"
  : "keyboard";

/** The action layer (12). Devices write into it in main.tsx, the game and the HUD read it. */
export const input = createInputHub(firstDevice);
/** What the HUD and the screens show and can ask for. */
export const playStore = createPlayStore(firstDevice);

const play = () => playStore.getState();
worldViewStore.subscribe(({ link }) => play().attach(link));
// The world listens only while nothing covers it.
const listen = () => {
  const { link, menuOpen } = worldViewStore.getState();
  const { panel, minigame } = play();
  input.setEnabled(link !== null && !menuOpen && panel === null && minigame === null);
};
worldViewStore.subscribe(listen);
playStore.subscribe(listen);

input.onDevice((device) => play().setDevice(device));
// Devices read the character's remapped keys and buttons through the hub (12).
input.setBindings(play().bindings);
playStore.subscribe(({ bindings }) => {
  if (bindings !== input.bindings()) input.setBindings(bindings);
});
input.onBuild((build) => play().setBuild(build));
// Manual combat (D-151): the hub follows the character's mode, the HUD follows drawn weapons,
// and changing what is held puts them away, as on the host.
input.setCombat({ manual: play().combatMode === "manual" });
playStore.subscribe(({ combatMode, selected }, before) => {
  const manual = combatMode === "manual";
  if (manual !== input.combat().manual) input.setCombat({ manual });
  if (selected !== before.selected) input.setCombat({ drawn: false });
});
input.onCombat((state) => play().setDrawn(state.drawn));
worldViewStore.subscribe(({ link }) => {
  if (!link) input.setCombat({ drawn: false });
});
// Build mode ends with the world it was used in.
worldViewStore.subscribe(({ link }) => {
  if (!link) input.setBuild({ on: false });
});
gameBus.on("world:stroke", ({ cells }) => play().setStroke(cells));
// Pick (11.2): in hand if it is on the hotbar, else what makes it.
gameBus.on("world:picked", ({ item }) => {
  const slot = hotbarSlotOf(play().inventory, item);
  if (slot >= 0) play().select(slot);
  else if (lookups.item(item)) play().lookUp(item);
});
input.onAction((action) => {
  // Photo mode (call 28) takes no actions: the menu button ends it.
  if (play().photo) {
    if (action.type === "menu") play().closePhoto();
    return;
  }
  switch (action.type) {
    case "hotbar":
      return play().select(action.slot);
    case "hotbarNext":
      return play().cycle(1);
    case "hotbarPrev":
      return play().cycle(-1);
    case "openBag":
      return play().open({ kind: "bag" });
    case "openChat":
      return play().open({ kind: "chat" });
    case "openAlmanac":
      return play().open({ kind: "almanac" });
    case "lookUp": {
      const held = play().inventory[play().selected];
      if (held) play().lookUp(held.item);
      return;
    }
    case "menu":
      return worldViewStore.getState().setMenuOpen(true);
    case "buildMode": {
      const on = !input.build().on;
      input.setBuild({ on });
      play().toast(on ? "ui.build.on" : "ui.build.off");
      return;
    }
    case "rotate": {
      const facing = FACINGS[(FACINGS.indexOf(input.build().facing) + 1) % FACINGS.length] ?? "s";
      input.setBuild({ facing });
      play().toast("ui.build.facing", { facing: t(`ui.build.facing.${facing}`) });
      return;
    }
    default:
      // The rest is for the world scene.
      return;
  }
});
// The key or button that opens a screen closes it again (issue #248). Escape and
// Start close whatever screen is open, then the menu.
input.onToggle((action) => {
  const view = worldViewStore.getState();
  const { panel } = play();
  if (action.type === "menu") {
    if (play().photo) play().closePhoto();
    else if (panel) play().close();
    else if (view.menuOpen) view.setMenuOpen(false);
    return;
  }
  if (view.menuOpen || !panel) return;
  if (action.type === "openBag" && panel.kind === "bag") play().close();
  if (action.type === "openAlmanac" && panel.kind === "almanac") play().close();
});
gameBus.on("world:prompt", ({ prompt, note, front }) =>
  play().setPrompt(prompt, note, front ?? null),
);
gameBus.on("world:aim", ({ aim }) => play().setAim(aim));
gameBus.on("world:heads", ({ heads }) => play().setHeads(heads));
gameBus.on("world:toast", ({ key, vars }) => play().toast(key, vars));
gameBus.on("world:place", ({ key }) => play().showPlace(key));
gameBus.on("world:boss", ({ boss }) => play().showBoss(boss));
gameBus.on("world:floor", ({ index }) => play().showFloor(index));
gameBus.on("world:station", ({ cell, station }) =>
  play().open({ kind: "workbench", cell, station }),
);
gameBus.on("world:board", ({ cell }) => play().open({ kind: "board", cell, tab: "requests" }));
gameBus.on("world:jobPick", ({ cell }) => play().pickJobCell(cell));
gameBus.on("world:sign", ({ cell }) => play().open({ kind: "sign", cell }));
gameBus.on("world:banner", ({ cell }) => play().open({ kind: "banner", cell }));
gameBus.on("world:workshop", ({ cell }) => play().open({ kind: "workshop", cell }));
gameBus.on("world:duct", ({ cell }) => play().open({ kind: "duct", cell }));
gameBus.on("world:signal", ({ cell }) => play().open({ kind: "signal", cell }));
gameBus.on("world:photo", (taken) => play().setPhoto({ taken }));
// P starts and ends photo mode on a keyboard (12). Touch and gamepads find it in the menu.
globalThis.addEventListener?.("keydown", (event: KeyboardEvent) => {
  if (event.code !== "KeyP" || event.repeat || event.ctrlKey || event.metaKey) return;
  // A key remapped to P keeps its action.
  if (Object.values(input.bindings()).includes("KeyP")) return;
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  const { link, menuOpen } = worldViewStore.getState();
  const { panel, minigame, photo } = play();
  if (!link || menuOpen || panel !== null || minigame !== null) return;
  if (photo) play().closePhoto();
  else play().openPhoto();
});
gameBus.on("world:mirror", ({ cell }) => play().open({ kind: "mirror", cell }));
gameBus.on("world:draughts", ({ cell }) => play().open({ kind: "draughts", cell }));
gameBus.on("world:helm", ({ cell }) => play().open({ kind: "helm", cell }));
gameBus.on("world:masterStone", (rite) => play().open({ kind: "rite", ...rite }));
gameBus.on("world:callingStone", ({ cell }) => play().open({ kind: "callingStone", cell }));
gameBus.on("world:golemBench", ({ cell }) => play().open({ kind: "golemBench", cell }));
gameBus.on("world:stargaze", ({ cell }) => {
  // A trace plate of Starwatch's vault opens its own constellation (5.8, D-371).
  const plate = plateConstellation(play().dungeon, cell);
  play().open({ kind: "stargaze", cell, ...(plate ? { plate } : {}) });
});
gameBus.on("world:starAltar", ({ cell }) => play().open({ kind: "starAltar", cell }));
gameBus.on("world:grindstone", ({ cell }) => play().open({ kind: "crystals", cell, op: "cut" }));
gameBus.on("world:desk", ({ cell }) =>
  play().open({ kind: "desk", cell, entry: null, aspect: null, placements: [] }),
);
gameBus.on("world:railStation", ({ cell }) => play().open({ kind: "railStation", cell }));
gameBus.on("world:blueprintPlace", ({ cell, rotation }) => play().placeBlueprint(cell, rotation));
gameBus.on("world:blueprintBox", ({ from, to }) =>
  play().open({ kind: "blueprintSave", from, to }),
);
gameBus.on("world:eddy", () => play().open({ kind: "eddy" }));
gameBus.on("world:cart", ({ cart }) => play().open({ kind: "cart", cart }));
gameBus.on("world:ride", ({ ride }) => play().setRide(ride));
gameBus.on("world:moveSite", ({ cell, rotation }) => play().placeMovedSite(cell, rotation));

/**
 * Looks up the thing in focus on a screen: a slot, or anything else that
 * names an item (R on a keyboard, a click of the right stick on a gamepad).
 */
export function lookUpFocused(): void {
  const item = (document.activeElement as HTMLElement | null)?.dataset["item"];
  if (item) play().lookUp(item);
}

// The screen stays on while a world is open (11.3).
let awake = false;
worldViewStore.subscribe(({ link }) => {
  if (awake === (link !== null)) return;
  awake = link !== null;
  void keepAwake(awake);
});

// Android's back button closes the screen on top (11.3). In a world with nothing open it
// opens the world menu, as Escape does, so a stray press never leaves the world.
void onBackButton((canGoBack) => {
  const view = worldViewStore.getState();
  if (view.link && !view.menuOpen && !play().panel && !play().minigame) {
    view.setMenuOpen(true);
    return true;
  }
  if (play().panel || view.menuOpen || canGoBack) {
    goBack();
    return true;
  }
  return false;
});

/** What the gamepad's B does in a menu: close the screen on top, else go back a page. */
export function goBack(): void {
  const panel = play().panel;
  // At the Research Desk, B takes back the last hex, then leaves the puzzle (12).
  if (panel?.kind === "desk" && panel.entry) {
    if (!play().deskTakeBack()) play().deskEntry(null);
    return;
  }
  if (panel) play().close();
  else if (worldViewStore.getState().menuOpen) worldViewStore.getState().setMenuOpen(false);
  else globalThis.history?.back();
}

// The smoke tests cannot see inside the canvas, so a dev build lets them ask the mirror.
if (import.meta.env.DEV) {
  let moved: { x: number; y: number } | null = null;
  gameBus.on("world:moved", (at) => {
    moved = at;
  });
  let light: { ambient: number; lights: number } | null = null;
  gameBus.on("world:light", (now) => {
    light = now;
  });
  worldViewStore.subscribe(({ link }) => {
    if (!link) moved = null;
    if (!link) light = null;
  });
  Object.assign(globalThis, {
    __azalea: {
      blockAt(x: number, y: number, z: number): string | null {
        const link = worldViewStore.getState().link;
        if (!link?.mirror.ready) return null;
        return lookups.blockTable.defOf(blockAt(link.mirror.grid, x, y, z))?.id ?? "air";
      },
      entityAt(x: number, y: number, z: number): { def: string; state: object } | null {
        const entity = worldViewStore.getState().link?.mirror.tileEntities.get(cellKey(x, y, z));
        return entity ? { def: entity.def, state: entity.state } : null;
      },
      self(): { x: number; y: number } | null {
        const link = worldViewStore.getState().link;
        const me = link?.snapshot()?.players.find((player) => player.sessionId === link.sessionId);
        // Where we have walked to on this side, ahead of the host's word on it.
        return moved ?? (me ? { x: me.x, y: me.y } : null);
      },
      /** What lies on the ground, as this client sees it. */
      drops(): { item: string; count: number; x: number; y: number }[] {
        const drops = worldViewStore.getState().link?.snapshot()?.drops ?? [];
        return drops.map(({ item, count, x, y }) => ({ item, count, x, y }));
      },
      /** Petals the Azalea has opened, as this client knows it. */
      blooms(): number | null {
        const link = worldViewStore.getState().link;
        return link?.mirror.ready ? link.mirror.blooms : null;
      },
      sky(): { day: number; minute: number; weather: string } | null {
        return worldViewStore.getState().link?.snapshot()?.sky ?? null;
      },
      /** Plays a baked effect on top of a block, to look at it (11.3). */
      effect(sprite: string, x: number, y: number, z: number, hold?: number): void {
        // With `hold` it stays on that frame for a few seconds, for a screenshot.
        gameBus.emit("dev:effect", { sprite, x, y, z, ...(hold === undefined ? {} : { hold }) });
      },
      /** Sends a message as this client, with the next seq (to set up a scene quickly). */
      send(type: string, payload: Record<string, unknown> = {}): void {
        const link = worldViewStore.getState().link;
        if (!link) return;
        link.send({ type, payload: { seq: link.nextSeq(), ...payload } } as ClientMessage);
      },
      /** The bag as this client knows it, slot by slot. */
      inventory(): (string | null)[] {
        const link = worldViewStore.getState().link;
        return link ? link.mirror.inventory.map((stack) => stack?.item ?? null) : [];
      },
      /** The zone's carts, as of the latest patch. */
      carts(): unknown[] {
        return worldViewStore.getState().link?.snapshot()?.carts ?? [];
      },
      /** The color of the hour over the world, and how many lights glow in view. */
      light(): { ambient: number; lights: number } | null {
        return light;
      },
    },
  });
}

/** True when the address asks for the renderer numbers (?debug). */
export const debugMode = new URLSearchParams(globalThis.location?.search ?? "").has("debug");

export const useSession = <T>(pick: (state: SessionState) => T): T => useStore(sessionStore, pick);
export const useWorlds = <T>(pick: (state: WorldsState) => T): T => useStore(worldsStore, pick);
export const useLocalWorlds = <T>(pick: (state: LocalWorldsState) => T): T =>
  useStore(localWorldsStore, pick);
export const useLobby = <T>(pick: (state: LobbyState) => T): T => useStore(lobbyStore, pick);
export const useWorldView = <T>(pick: (state: WorldViewState) => T): T =>
  useStore(worldViewStore, pick);
export const usePlay = <T>(pick: (state: PlayState) => T): T => useStore(playStore, pick);
