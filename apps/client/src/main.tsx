import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { watchErrors } from "./bugReports/consoleErrors";
import { createGame } from "./game/createGame";
import { createWorldRuntime } from "./game/worldRuntime";
import { startGamepad } from "./input/gamepad";
import { startKeyboardMouse } from "./input/keyboard";
import { startTouch } from "./input/touch";
import { capstoneReady } from "./ui/callings";
import { reactErrorOptions, startMonitoring } from "./monitoring";
import { inShell } from "./platform/shell";
import { debugMode, input, playStore, worldViewStore } from "./services";
import "./styles/index.css";

// First, so that anything that goes wrong while starting is reported.
startMonitoring(import.meta.env);
// The last few errors go with a bug report (issue 241).
watchErrors();

const gameParent = document.getElementById("game");
const uiRoot = document.getElementById("root");
if (!gameParent || !uiRoot) throw new Error("index.html is missing #game or #root");

const game = createGame(gameParent);
// Every device writes into the one action layer (12). Nothing else reads a device.
startKeyboardMouse(input, window, gameParent);
startTouch(input, gameParent, (stick) => playStore.getState().setStick(stick));
// The bag's button held uses a capstone, only while one is ready (v0.7, 12).
startGamepad(input, () => capstoneReady(playStore.getState().callings));
const runtime = createWorldRuntime(game, input, debugMode);
// The UI says which world to show. Nothing else crosses over.
worldViewStore.subscribe(({ link }) => runtime.show(link));

createRoot(uiRoot, reactErrorOptions).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Once loaded, the web app opens with no network, so local worlds play offline (call 47).
// The shells carry their files with them, and a dev server has nothing to keep.
if (import.meta.env.PROD && !inShell && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}
