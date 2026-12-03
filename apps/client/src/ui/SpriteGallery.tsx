import { SPRITES, type SpriteId } from "@azalea/art";
import { useEffect, useState } from "react";
import { frameStyle, parseAtlas, type AtlasPage } from "../atlas";
import { t } from "../i18n";
import { useRouter } from "../router";
import { Button, Panel } from "./controls";

const SCALES = [2, 4, 8] as const;
const ATLAS_URL = "/atlas";

type Pages = Record<string, AtlasPage>;
type LoadState = { status: "loading" } | { status: "failed" } | { status: "ready"; pages: Pages };

const spriteIds = Object.keys(SPRITES) as SpriteId[];
const atlasNames = [...new Set(spriteIds.map((id) => SPRITES[id].atlas))];

async function loadPages(): Promise<Pages> {
  const entries = await Promise.all(
    atlasNames.map(async (name) => {
      const response = await fetch(`${ATLAS_URL}/${name}.json`);
      if (!response.ok) throw new Error(`atlas ${name}: ${response.status}`);
      const page = parseAtlas(await response.json(), ATLAS_URL);
      if (!page) throw new Error(`atlas ${name}: unexpected shape`);
      return [name, page] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/**
 * /dev/sprites: every sprite in the atlases, for art review. Shows each one at
 * a whole-number scale, alone or tiled 3x3 to check seams.
 */
export function SpriteGallery() {
  const navigate = useRouter((state) => state.navigate);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [scale, setScale] = useState<(typeof SCALES)[number]>(4);
  const [tiled, setTiled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadPages().then(
      (pages) => !cancelled && setLoad({ status: "ready", pages }),
      () => !cancelled && setLoad({ status: "failed" }),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-4 p-3 sm:p-6">
      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => navigate({ screen: "title" })}>{t("ui.common.back")}</Button>
          {/* Proves error reporting works end to end. Harmless: nothing else happens. */}
          <Button
            quiet
            onClick={() => {
              throw new Error("Azalea test error, sent on purpose from the sprite gallery");
            }}
          >
            {t("ui.dev.sprites.testError")}
          </Button>
          <h1 className="mr-auto text-2xl font-bold">{t("ui.dev.sprites.title")}</h1>
          <span className="text-ink-2">
            {t("ui.dev.sprites.count", { count: spriteIds.length })}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {SCALES.map((value) => (
            <Button key={value} active={scale === value} onClick={() => setScale(value)}>
              {t("ui.dev.sprites.scale", { scale: value })}
            </Button>
          ))}
          <Button active={!tiled} onClick={() => setTiled(false)}>
            {t("ui.dev.sprites.single")}
          </Button>
          <Button active={tiled} onClick={() => setTiled(true)}>
            {t("ui.dev.sprites.tiled")}
          </Button>
        </div>
      </Panel>

      <Panel className="flex-1">
        {load.status === "loading" && <p role="status">{t("ui.common.loading")}</p>}
        {load.status === "failed" && <p role="alert">{t("ui.dev.sprites.loadFailed")}</p>}
        {load.status === "ready" && spriteIds.length === 0 && <p>{t("ui.dev.sprites.empty")}</p>}
        {load.status === "ready" && (
          <ul className="flex flex-wrap gap-4">
            {spriteIds.map((id) => (
              <SpriteCard key={id} id={id} pages={load.pages} scale={scale} tiled={tiled} />
            ))}
          </ul>
        )}
      </Panel>
    </main>
  );
}

interface SpriteCardProps {
  id: SpriteId;
  pages: Pages;
  scale: number;
  tiled: boolean;
}

function SpriteCard({ id, pages, scale, tiled }: SpriteCardProps) {
  const meta = SPRITES[id];
  const page = pages[meta.atlas];
  // Animated sprites are stored as "id#0", "id#1", ... The gallery shows the first frame.
  const frame = page?.frames[id] ?? page?.frames[`${id}#0`];
  if (!page || !frame) return null;

  const style = frameStyle(page, frame, scale);
  const copies = tiled ? 9 : 1;
  return (
    <li className="flex flex-col items-center gap-2 px-frame bg-sky-3 p-3 [--frame:var(--color-sky-1)]">
      <div
        className="grid"
        style={{ gridTemplateColumns: `repeat(${tiled ? 3 : 1}, ${style.width}px)` }}
        role="img"
        aria-label={id}
      >
        {Array.from({ length: copies }, (_, i) => (
          <div key={i} className="pixelated" style={style} />
        ))}
      </div>
      <code className="max-w-48 text-center text-xs break-all">{id}</code>
      <span className="text-xs text-ink-2">
        {meta.size[0]}x{meta.size[1]}
        {meta.frames > 1 && `, ${t("ui.dev.sprites.frames", { count: meta.frames })}`}
      </span>
    </li>
  );
}
