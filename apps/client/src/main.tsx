import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { createGame } from "./game/createGame";
import { createWorldRuntime } from "./game/worldRuntime";
import { startKeyboard } from "./input/keyboard";
import { reactErrorOptions, startMonitoring } from "./monitoring";
import { debugMode, worldViewStore } from "./services";
import "./styles/index.css";

// First, so that anything that goes wrong while starting is reported.
startMonitoring(import.meta.env);

const gameParent = document.getElementById("game");
const uiRoot = document.getElementById("root");
if (!gameParent || !uiRoot) throw new Error("index.html is missing #game or #root");

const game = createGame(gameParent);
const keyboard = startKeyboard(window);
const runtime = createWorldRuntime(game, keyboard, debugMode);
// The UI says which world to show and whether a menu is in the way. Nothing else crosses over.
worldViewStore.subscribe(({ link, menuOpen }) => {
  runtime.show(link);
  keyboard.setEnabled(link !== null && !menuOpen);
});

createRoot(uiRoot, reactErrorOptions).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
