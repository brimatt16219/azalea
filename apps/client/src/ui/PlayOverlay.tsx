import { usePlay } from "../services";
import { BagScreen } from "./BagScreen";
import { ChatBox } from "./ChatBox";
import { ChestScreen } from "./ChestScreen";
import { Hud } from "./Hud";
import { WorkbenchScreen } from "./WorkbenchScreen";

/** Everything drawn over the world: the HUD, or the one screen that is open. */
export function PlayOverlay() {
  const panel = usePlay((state) => state.panel);
  switch (panel?.kind) {
    case "bag":
      return <BagScreen />;
    case "chat":
      return <ChatBox />;
    case "chest":
      return <ChestScreen />;
    case "workbench":
      return <WorkbenchScreen />;
    default:
      return <Hud />;
  }
}
