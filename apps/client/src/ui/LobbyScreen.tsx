import { useEffect, useState } from "react";
import { t } from "../i18n";
import { pathOf, useRouter } from "../router";
import {
  hapticsOn,
  EFFECTS_LEVELS,
  effectsLevel,
  lightingLevel,
  setEffectsLevel,
  minimapSize,
  setHapticsOn,
  setLightingLevel,
  setMinimapSize,
  setTouchHand,
  setViewTurn,
  touchHand,
  viewTurn,
  type TouchHand,
} from "../settings";
import { turnBy } from "../game/view";
import { MINIMAP_SIZES } from "./minimapIcons";
import {
  config,
  useLobby,
  useLocalWorlds,
  usePlay,
  useSession,
  useWorldView,
  useWorlds,
} from "../services";
import { BugReportScreen } from "./BugReportScreen";
import { Button, Notice, Screen, Waiting } from "./controls";
import { ControlsScreen } from "./ControlsScreen";
import { DevTools } from "./DevTools";
import { FilterSetting } from "./HomeScreens";
import { PlayOverlay } from "./PlayOverlay";
import { inShell } from "../platform/shell";

/**
 * Inside a world. While the island arrives this is a waiting screen. After
 * that the world itself shows, and this panel (who is here, inviting, leaving)
 * is the menu over it.
 */
export function LobbyScreen({ worldId, local = false }: { worldId: string; local?: boolean }) {
  const navigate = useRouter((state) => state.navigate);
  const isGuest = useSession((state) => state.me?.isGuest ?? false);
  const linkGoogle = useSession((state) => state.linkGoogle);
  const online = useWorlds((state) => state.worlds?.find((w) => w.id === worldId));
  const offline = useLocalWorlds((state) => state.worlds?.find((w) => w.id === worldId));
  const loadLocal = useLocalWorlds((state) => state.load);
  const world = local ? offline : online;
  const worldsLoaded = useWorlds((state) => state.worlds !== null);
  const loadWorlds = useWorlds((state) => state.load);
  const status = useLobby((state) => state.status);
  const players = useLobby((state) => state.players);
  const selfSessionId = useLobby((state) => state.selfSessionId);
  const error = useLobby((state) => state.error);
  const needsRefresh = useLobby((state) => state.needsRefresh);
  const inviteCode = useLobby((state) => state.inviteCode);
  const inviteBusy = useLobby((state) => state.inviteBusy);
  const enter = useLobby((state) => state.enter);
  const leave = useLobby((state) => state.leave);
  const createInvite = useLobby((state) => state.createInvite);
  const link = useLobby((state) => state.link);
  const show = useWorldView((state) => state.show);
  const menuOpen = useWorldView((state) => state.menuOpen);
  const setMenuOpen = useWorldView((state) => state.setMenuOpen);
  const openPhoto = usePlay((state) => state.openPhoto);
  const openPanel = usePlay((state) => state.open);
  const [copied, setCopied] = useState(false);
  const [lighting, setLighting] = useState(lightingLevel);
  const [effects, setEffects] = useState(effectsLevel);
  const [minimap, setMinimap] = useState(minimapSize);
  const easy = usePlay((state) => state.easy);
  const setEasy = usePlay((state) => state.setEasy);
  const combatMode = usePlay((state) => state.combatMode);
  const setCombatMode = usePlay((state) => state.setCombatMode);
  const [controls, setControls] = useState(false);
  const [hand, setHand] = useState(touchHand);
  const [buzz, setBuzz] = useState(hapticsOn);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    show(link);
    return () => show(null);
  }, [link, show]);

  // A report screen goes with the menu, which a gamepad's B can close from under it.
  useEffect(() => {
    if (!menuOpen) setReporting(false);
  }, [menuOpen]);

  useEffect(() => {
    void enter(worldId, local);
    return leave;
  }, [worldId, local, enter, leave]);

  useEffect(() => {
    // A local world is named from this device; online names need the server.
    if (local) void loadLocal();
    else if (!worldsLoaded) void loadWorlds();
  }, [local, worldsLoaded, loadWorlds, loadLocal]);

  const inviteLink = inviteCode
    ? window.location.origin + pathOf({ screen: "join", code: inviteCode })
    : "";

  const invite = async () => {
    setCopied(false);
    const code = await createInvite();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(
        window.location.origin + pathOf({ screen: "join", code }),
      );
      setCopied(true);
    } catch {
      // No clipboard (older browser, or permission refused). The code and link are on screen.
    }
  };

  const backToWorlds = () => navigate({ screen: local ? "local" : "worlds" });

  if (status === "ended") {
    return (
      <Screen>
        <Notice message={error} />
        <div className="mt-5 flex flex-col gap-3">
          {needsRefresh && inShell ? null : needsRefresh ? (
            <Button autoFocus onClick={() => window.location.reload()}>
              {t("ui.refresh.button")}
            </Button>
          ) : (
            <Button autoFocus onClick={() => void enter(worldId, local)}>
              {t("ui.common.retry")}
            </Button>
          )}
          <Button quiet onClick={backToWorlds}>
            {t(local ? "ui.local.backToList" : "ui.lobby.backToWorlds")}
          </Button>
        </div>
      </Screen>
    );
  }

  if (status !== "connected" || !link) {
    return (
      <Screen>
        <Waiting message="ui.lobby.connecting" />
      </Screen>
    );
  }

  if (!menuOpen) return <PlayOverlay />;
  if (controls) return <ControlsScreen onClose={() => setControls(false)} />;
  if (reporting) {
    return <BugReportScreen world={{ id: worldId, local }} onClose={() => setReporting(false)} />;
  }

  return (
    <Screen>
      <h1 className="text-2xl font-bold break-words">{world?.name ?? t("app.name")}</h1>
      <Button autoFocus className="mt-4 w-full" onClick={() => setMenuOpen(false)}>
        {t("ui.world.backToIsland")}
      </Button>

      <h2 className="mt-5 text-lg font-bold">{t("ui.lobby.players")}</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {players.map((player) => (
          <li
            key={player.sessionId}
            className="px-frame bg-sky-4 px-3 py-2 font-bold break-words [--frame:var(--color-wood-4)]"
          >
            {player.name}
            {player.sessionId === selfSessionId && (
              <span className="ml-2 font-normal text-ink-2">{t("ui.lobby.you")}</span>
            )}
            {player.isGuest && (
              <span className="ml-2 font-normal text-ink-3">{t("ui.lobby.guest")}</span>
            )}
          </li>
        ))}
      </ul>

      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.lighting")}</h2>
      <div className="mt-2 flex gap-2">
        {(["full", "low"] as const).map((level) => (
          <Button
            key={level}
            quiet
            active={lighting === level}
            className="flex-1"
            onClick={() => {
              setLightingLevel(level);
              setLighting(level);
            }}
          >
            {t(`ui.menu.lighting.${level}`)}
          </Button>
        ))}
      </div>

      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.effects")}</h2>
      <div className="mt-2 flex gap-2">
        {EFFECTS_LEVELS.map((level) => (
          <Button
            key={level}
            quiet
            active={effects === level}
            className="flex-1"
            onClick={() => {
              setEffectsLevel(level);
              setEffects(level);
            }}
          >
            {t(`ui.menu.effects.${level}`)}
          </Button>
        ))}
      </div>

      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.minimap")}</h2>
      <p className="text-sm opacity-80">{t("ui.menu.minimap.hint")}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {MINIMAP_SIZES.map((size) => (
          <Button
            key={size}
            quiet
            active={minimap === size}
            onClick={() => {
              setMinimapSize(size);
              setMinimap(size);
            }}
          >
            {t(`ui.menu.minimap.${size}`)}
          </Button>
        ))}
      </div>

      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.minigames")}</h2>
      <p className="text-sm opacity-80">{t("ui.menu.minigames.hint")}</p>
      <div className="mt-2 flex gap-2">
        {([false, true] as const).map((on) => (
          <Button
            key={String(on)}
            quiet
            active={easy === on}
            className="flex-1"
            onClick={() => setEasy(on)}
          >
            {t(on ? "ui.menu.minigames.easy" : "ui.menu.minigames.normal")}
          </Button>
        ))}
      </div>

      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.combat")}</h2>
      <p className="text-sm opacity-80">{t("ui.menu.combat.hint")}</p>
      <div className="mt-2 flex gap-2">
        {(["auto", "manual"] as const).map((mode) => (
          <Button
            key={mode}
            quiet
            active={combatMode === mode}
            className="flex-1"
            onClick={() => setCombatMode(mode)}
          >
            {t(`ui.menu.combat.${mode}`)}
          </Button>
        ))}
      </div>

      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.view")}</h2>
      <p className="text-sm opacity-80">{t(`ui.menu.view.north.${viewTurn()}`)}</p>
      <div className="mt-2 flex gap-2">
        {([-1, 1] as const).map((way) => (
          <Button
            key={way}
            quiet
            className="flex-1"
            onClick={() => {
              setMenuOpen(false);
              setViewTurn(turnBy(viewTurn(), way));
            }}
          >
            {t(way < 0 ? "ui.controls.action.turnLeft" : "ui.controls.action.turnRight")}
          </Button>
        ))}
      </div>

      <Button
        quiet
        className="mt-5 w-full"
        onClick={() => {
          setMenuOpen(false);
          openPhoto();
        }}
      >
        {t("ui.menu.photo")}
      </Button>

      <Button
        quiet
        className="mt-2 w-full"
        onClick={() => {
          setMenuOpen(false);
          openPanel({ kind: "map" });
        }}
      >
        {t("ui.map.title")}
      </Button>

      <Button
        quiet
        className="mt-2 w-full"
        onClick={() => {
          setMenuOpen(false);
          openPanel({ kind: "island" });
        }}
      >
        {t("ui.menu.island")}
      </Button>

      <Button
        quiet
        className="mt-2 w-full"
        onClick={() => {
          setMenuOpen(false);
          openPanel({ kind: "chart", boat: false });
        }}
      >
        {t("ui.menu.chart")}
      </Button>

      <FilterSetting />

      <Button quiet className="mt-5 w-full" onClick={() => setControls(true)}>
        {t("ui.menu.controls")}
      </Button>

      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.touchHand")}</h2>
      <p className="text-sm opacity-80">{t("ui.menu.touchHand.hint")}</p>
      <div className="mt-2 flex gap-2">
        {(["both", "left", "right"] as const satisfies readonly TouchHand[]).map((each) => (
          <Button
            key={each}
            quiet
            active={hand === each}
            className="flex-1 !px-1"
            onClick={() => {
              setTouchHand(each);
              setHand(each);
            }}
          >
            {t(`ui.menu.touchHand.${each}`)}
          </Button>
        ))}
      </div>

      <h2 className="mt-5 text-lg font-bold">{t("ui.menu.haptics")}</h2>
      <p className="text-sm opacity-80">{t("ui.menu.haptics.hint")}</p>
      <div className="mt-2 flex gap-2">
        {([true, false] as const).map((on) => (
          <Button
            key={String(on)}
            quiet
            active={buzz === on}
            className="flex-1"
            onClick={() => {
              setHapticsOn(on);
              setBuzz(on);
            }}
          >
            {t(on ? "ui.menu.haptics.on" : "ui.menu.haptics.off")}
          </Button>
        ))}
      </div>

      {online?.role === "owner" && !local && (
        <div className="mt-5">
          <Button className="w-full" disabled={inviteBusy} onClick={() => void invite()}>
            {t("ui.lobby.invite")}
          </Button>
          {inviteCode && (
            <div role="status" className="px-frame mt-3 bg-sky-4 p-3 [--frame:var(--color-leaf-3)]">
              <p>{copied ? t("ui.lobby.inviteCopied") : t("ui.lobby.inviteReady")}</p>
              <p className="mt-2 text-ink-2">{t("ui.lobby.inviteCode")}</p>
              <p className="text-2xl font-bold tracking-widest select-all">{inviteCode}</p>
              <p className="mt-2 text-ink-2">{t("ui.lobby.inviteLink")}</p>
              <p className="break-all select-all">{inviteLink}</p>
            </div>
          )}
        </div>
      )}

      <Button quiet className="mt-5 w-full" onClick={() => setReporting(true)}>
        {t("ui.bug.open")}
      </Button>

      <DevTools />

      <Notice message={error} />

      {/* Shown only when there is a way to act on it. Kind, never blocking. */}
      {isGuest && config.googleSignIn && !local && (
        <div className="px-frame mt-5 bg-glow-2 p-3 [--frame:var(--color-glow-1)]">
          <p>{t("ui.lobby.saveProgress")}</p>
          <Button quiet className="mt-3 w-full" onClick={() => void linkGoogle()}>
            {t("ui.lobby.linkGoogle")}
          </Button>
        </div>
      )}

      <Button quiet className="mt-5 w-full" onClick={backToWorlds}>
        {t("ui.lobby.leave")}
      </Button>
    </Screen>
  );
}
