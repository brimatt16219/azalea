import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { createGame } from "./game/createGame";
import { createWorldRuntime } from "./game/worldRuntime";
import { startGamepad } from "./input/gamepad";
import { startKeyboardMouse } from "./input/keyboard";
import { startTouch } from "./input/touch";
import { reactErrorOptions, startMonitoring } from "./monitoring";
import { debugMode, input, playStore, worldViewStore } from "./services";
import "./styles/index.css";

// First, so that anything that goes wrong while starting is reported.
startMonitoring(import.meta.env);

const gameParent = document.getElementById("game");
const uiRoot = document.getElementById("root");
if (!gameParent || !uiRoot) throw new Error("index.html is missing #game or #root");

const game = createGame(gameParent);
// Every device writes into the one action layer (12). Nothing else reads a device.
startKeyboardMouse(input, window, gameParent);
startTouch(input, gameParent, (stick) => playStore.getState().setStick(stick));
startGamepad(input);
const runtime = createWorldRuntime(game, input, debugMode);
// The UI says which world to show. Nothing else crosses over.
worldViewStore.subscribe(({ link }) => runtime.show(link));

createRoot(uiRoot, reactErrorOptions).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
