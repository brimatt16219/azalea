import { hexColor } from "@azalea/art";
import Phaser from "phaser";
import { BootScene } from "./BootScene";
import { WorldScene } from "./WorldScene";

/**
 * Creates the Phaser game behind the React overlay.
 * WebGL with hard pixels, and a canvas that always matches the window.
 */
export function createGame(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: hexColor("sky_2"),
    // Sets antialias off and roundPixels on.
    pixelArt: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: "100%",
      height: "100%",
    },
    // Menus are plain DOM. Phaser must not swallow keys or touches meant for them.
    input: { keyboard: false, mouse: false, touch: false },
    banner: false,
    // Only the first scene starts by itself. The world scene runs on top of the sky
    // once a world is ready (see worldRuntime).
    scene: [BootScene, WorldScene],
  });
}
