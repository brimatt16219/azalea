import type Phaser from "phaser";
import type { MoveSource } from "../input/keyboard";
import type { WorldLink } from "../net/WorldLink";
import { ATLAS } from "./atlas";
import { WORLD_SCENE, type WorldSceneData } from "./WorldScene";

/**
 * Shows the world scene while there is a world to show, and takes it down
 * again when there is not. The UI decides when (by handing over a link), and
 * never touches Phaser itself.
 */
export function createWorldRuntime(game: Phaser.Game, input: MoveSource, debug: boolean) {
  let wanted: WorldLink | null = null;
  let shown: WorldLink | null = null;
  let queued = false;

  const sync = () => {
    queued = false;
    // Not before the game has booted and the boot scene has loaded the atlas.
    if (!game.isBooted || !game.textures.exists(ATLAS)) return;
    if (wanted === shown) return;
    if (shown) game.scene.stop(WORLD_SCENE);
    shown = wanted;
    if (wanted) {
      const data: WorldSceneData = { link: wanted, input, debug };
      game.scene.run(WORLD_SCENE, data);
    }
  };

  game.events.once("ready", sync);
  game.textures.once(`addtexture-${ATLAS}`, sync);

  return {
    /** Call with the current link whenever it changes. Null hides the world. */
    show(link: WorldLink | null): void {
      wanted = link;
      // A quick show, hide, show settles on the last one before anything is started.
      if (queued) return;
      queued = true;
      queueMicrotask(sync);
    },
  };
}
