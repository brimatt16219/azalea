import { useEffect } from "react";
import { t } from "./i18n";
import { isCapturing } from "./input/capture";
import { startGamepadFocus } from "./input/gamepadFocus";
import { useRouter } from "./router";
import { goBack, input, lookUpFocused, useSession } from "./services";
import { Button, Notice, Screen, Waiting } from "./ui/controls";
import { JoinScreen } from "./ui/JoinScreen";
import { LobbyScreen } from "./ui/LobbyScreen";
import { LocalWorldsScreen } from "./ui/LocalWorldsScreen";
import { NameScreen } from "./ui/NameScreen";
import { SpriteGallery } from "./ui/SpriteGallery";
import { TerrainCheck } from "./ui/TerrainCheck";
import { TitleScreen } from "./ui/TitleScreen";
import { WorldsScreen } from "./ui/WorldsScreen";

export function App() {
  const route = useRouter((state) => state.route);
  const sync = useRouter((state) => state.sync);
  const navigate = useRouter((state) => state.navigate);
  const status = useSession((state) => state.status);
  const error = useSession((state) => state.error);
  const start = useSession((state) => state.start);

  useEffect(() => {
    const onPopState = () => sync(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    // In a menu the pad moves the focus. In the world it steers the character instead.
    // While the Controls screen waits for a button, the pad is not moving the focus either.
    const stopGamepad = startGamepadFocus(
      goBack,
      () => input.enabled || isCapturing(),
      lookUpFocused,
    );
    return () => {
      window.removeEventListener("popstate", onPopState);
      stopGamepad();
    };
  }, [sync]);

  useEffect(() => {
    void start();
  }, [start]);

  // Signed in and on the front page: go to your worlds. Back should not bounce here again.
  const atFront = route.screen === "title" && status === "ready";
  useEffect(() => {
    if (atFront) navigate({ screen: "worlds" }, { replace: true });
  }, [atFront, navigate]);

  // The sprite gallery is a tool, open to anyone.
  if (route.screen === "sprites") return <SpriteGallery />;
  // So is the renderer check: a filled island with nobody behind it.
  if (route.screen === "terrain") return <TerrainCheck />;
  if (route.screen === "fight") return <TerrainCheck busy />;

  // Offline worlds need no account and no network (call 47).
  if (route.screen === "local") return <LocalWorldsScreen />;
  if (route.screen === "localWorld") {
    return <LobbyScreen key={route.worldId} worldId={route.worldId} local />;
  }

  // Who you are comes first. The address stays put, so an invite link survives signing in.
  switch (status) {
    case "loading":
      return (
        <Screen>
          <Waiting />
        </Screen>
      );
    case "unreachable":
      return (
        <Screen>
          <Notice message={error} />
          <Button autoFocus className="mt-5 w-full" onClick={() => void start()}>
            {t("ui.common.retry")}
          </Button>
          <Button quiet className="mt-3 w-full" onClick={() => navigate({ screen: "local" })}>
            {t("ui.local.play")}
          </Button>
        </Screen>
      );
    case "signedOut":
      return <TitleScreen />;
    case "needsName":
      return <NameScreen />;
    case "ready":
      break;
  }

  const toWorlds = () => navigate({ screen: "worlds" });
  switch (route.screen) {
    case "title":
    case "worlds":
      return <WorldsScreen />;
    case "name":
      return <NameScreen onDone={toWorlds} onCancel={toWorlds} />;
    case "world":
      return <LobbyScreen key={route.worldId} worldId={route.worldId} />;
    case "join":
      return <JoinScreen key={route.code} code={route.code} />;
  }
}
