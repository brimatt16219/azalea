import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { frameStyle, parseAtlas, type AtlasPage } from "../atlas";
import { lookups } from "../net/WorldMirror";

const ATLAS_URL = "/atlas";
let page: AtlasPage | null = null;
let loading: Promise<void> | null = null;
const waiting = new Set<() => void>();

function load(): void {
  loading ??= fetch(`${ATLAS_URL}/atlas.json`)
    .then((response) => response.json())
    .then((json: unknown) => {
      page = parseAtlas(json, ATLAS_URL);
      for (const listener of [...waiting]) listener();
    })
    .catch(() => {
      // Without the atlas the screens still work, with empty squares for pictures.
      loading = null;
    });
}

const subscribe = (listener: () => void) => {
  waiting.add(listener);
  load();
  return () => {
    waiting.delete(listener);
  };
};

/** The atlas page, once it has loaded. Fetched once for the whole app. */
export function useAtlas(): AtlasPage | null {
  return useSyncExternalStore(subscribe, () => page);
}

/** Whole-number size for HUD pictures: bigger on big windows. */
export function useUiScale(): 2 | 3 {
  const pick = (): 2 | 3 => (window.innerWidth >= 900 && window.innerHeight >= 700 ? 3 : 2);
  const [scale, setScale] = useState(pick);
  useEffect(() => {
    const onResize = () => setScale(pick());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return scale;
}

interface SpriteProps {
  /** A sprite id. The first frame is shown for animated ones. */
  id: string;
  scale: number;
  className?: string;
  /** Where it sits, for a piece laid over another (a sparkle on a slot). */
  style?: CSSProperties;
}

/** One sprite from the atlas, at a whole-number scale with hard pixels. */
export function Sprite({ id, scale, className = "", style }: SpriteProps) {
  const atlas = useAtlas();
  // An item drawn with another sprite (a part in its material, a mesh) is asked for by its id.
  const look = atlas && !(id in atlas.frames) ? (lookups.item(id)?.sprite ?? id) : id;
  const frame = atlas?.frames[look] ?? atlas?.frames[`${look}#0`];
  if (!atlas || !frame) return null;
  return (
    <span
      aria-hidden
      className={`pixelated pointer-events-none block shrink-0 ${className}`}
      style={{ ...frameStyle(atlas, frame, scale), ...style }}
    />
  );
}
