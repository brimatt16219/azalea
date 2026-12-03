import { useEffect } from "react";
import { createDemoWorld } from "../net/demoWorld";
import { useWorldView } from "../services";
import { PlayOverlay } from "./PlayOverlay";

/**
 * The renderer check (docs/20-milestone-v0.1-spec.md, 11.2): 9 full chunks of
 * terrain with nobody behind them. Open /dev/terrain?debug for the numbers.
 */
export function TerrainCheck() {
  const show = useWorldView((state) => state.show);
  const setMenuOpen = useWorldView((state) => state.setMenuOpen);
  const menuOpen = useWorldView((state) => state.menuOpen);

  useEffect(() => {
    const demo = createDemoWorld();
    show(demo.link);
    return () => {
      show(null);
      demo.stop();
    };
  }, [show]);

  // There is no menu here, so the button does nothing.
  useEffect(() => {
    if (menuOpen) setMenuOpen(false);
  }, [menuOpen, setMenuOpen]);

  return <PlayOverlay />;
}
