import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { createGame } from "./game/createGame";
import { reactErrorOptions, startMonitoring } from "./monitoring";
import "./styles/index.css";

// First, so that anything that goes wrong while starting is reported.
startMonitoring(import.meta.env);

const gameParent = document.getElementById("game");
const uiRoot = document.getElementById("root");
if (!gameParent || !uiRoot) throw new Error("index.html is missing #game or #root");

createGame(gameParent);

createRoot(uiRoot, reactErrorOptions).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
