import { createStore, type StoreApi } from "zustand/vanilla";
import type { WorldLink } from "../net/WorldLink";

export interface WorldStats {
  fps: number;
  drawCalls: number;
  faces: number;
}

export interface WorldViewState {
  /** The world to draw, or null for none. The game layer watches this. */
  link: WorldLink | null;
  /** True while a menu covers the world. Movement keys rest meanwhile. */
  menuOpen: boolean;
  /** Renderer numbers, only filled in debug mode. */
  stats: WorldStats | null;
  show(link: WorldLink | null): void;
  setMenuOpen(open: boolean): void;
  setStats(stats: WorldStats): void;
}

/**
 * What the UI wants the game layer to show. The UI writes here and the game
 * layer listens, so neither touches the other (docs/01-architecture.md).
 */
export function createWorldViewStore(): StoreApi<WorldViewState> {
  return createStore<WorldViewState>((set) => ({
    link: null,
    menuOpen: false,
    stats: null,
    show: (link) => set({ link, menuOpen: false, stats: null }),
    setMenuOpen: (menuOpen) => set({ menuOpen }),
    setStats: (stats) => set({ stats }),
  }));
}
