import { hexColor } from "@azalea/art";
import { useEffect, useState } from "react";
import { PHOTO_FILTERS, PHOTO_FRAMES, frameBands, frameRects } from "../game/photo";
import { t } from "../i18n";
import { usePlay } from "../services";
import { Button, Panel } from "./controls";

/** How big a frame's pixel is on screen while framing a photo. */
const PREVIEW_SCALE = 3;

/** The window's size, kept as it changes, for the frame drawn over the world. */
function useWindowSize(): { width: number; height: number } {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

/**
 * Photo mode (call 28, D-136): the HUD is gone and the world pans under a
 * bar of choices. The frame shows over the world as it will be in the photo;
 * the filter shows once the photo is taken. Nothing here needs hover, and a
 * gamepad moves through the buttons with the focus as on every screen.
 */
export function PhotoBar() {
  const photo = usePlay((state) => state.photo);
  const setPhoto = usePlay((state) => state.setPhoto);
  const takePhoto = usePlay((state) => state.takePhoto);
  const closePhoto = usePlay((state) => state.closePhoto);
  const { width, height } = useWindowSize();
  if (!photo) return null;

  if (photo.taken) {
    return (
      <main className="fixed inset-0 flex items-start justify-center overflow-y-auto p-3">
        <Panel className="w-full max-w-2xl sm:my-auto">
          <h1 className="text-2xl font-bold">{t("ui.photo.taken")}</h1>
          <img
            src={photo.taken.url}
            alt={t("ui.photo.taken")}
            className="mt-3 w-full [image-rendering:pixelated]"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={photo.taken.url}
              download={photo.taken.name}
              className="px-frame px-focus px-lip px-press min-h-11 bg-wood-5 px-4 py-2 text-base font-bold text-ink-1"
            >
              {t("ui.photo.save")}
            </a>
            <Button quiet autoFocus onClick={() => setPhoto({ taken: null })}>
              {t("ui.photo.again")}
            </Button>
            <Button quiet onClick={closePhoto}>
              {t("ui.photo.done")}
            </Button>
          </div>
        </Panel>
      </main>
    );
  }

  const bands = frameBands(photo.frame);
  return (
    <>
      {/* The frame, drawn over the world where the photo will have it. */}
      <div className="pointer-events-none fixed inset-0" aria-hidden>
        {frameRects(photo.frame, PREVIEW_SCALE, width, height).map((rect, i) => {
          const band = bands[i];
          if (!band) return null;
          const side = band.width * PREVIEW_SCALE;
          return (
            <div
              key={i}
              className="absolute"
              style={{
                left: rect.x,
                top: rect.y,
                width: rect.w,
                height: rect.h,
                borderStyle: "solid",
                borderColor: hexColor(band.color),
                borderWidth: `${side}px ${side}px ${side + (band.extraBottom ?? 0) * PREVIEW_SCALE}px`,
              }}
            />
          );
        })}
      </div>
      <div className="fixed inset-x-0 bottom-0 flex justify-center p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <Panel className="w-full max-w-2xl">
          <p className="text-sm text-ink-2">{t("ui.photo.hint")}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="w-14 text-ink-2">{t("ui.photo.filter")}</span>
            {PHOTO_FILTERS.map((filter) => (
              <Button
                key={filter}
                quiet
                active={photo.filter === filter}
                onClick={() => setPhoto({ filter })}
              >
                {t(`ui.photo.filter.${filter}`)}
              </Button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="w-14 text-ink-2">{t("ui.photo.frame")}</span>
            {PHOTO_FRAMES.map((frame) => (
              <Button
                key={frame}
                quiet
                active={photo.frame === frame}
                onClick={() => setPhoto({ frame })}
              >
                {t(`ui.photo.frame.${frame}`)}
              </Button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Button autoFocus className="flex-1" onClick={takePhoto}>
              {t("ui.photo.take")}
            </Button>
            <Button quiet onClick={closePhoto}>
              {t("ui.photo.done")}
            </Button>
          </div>
        </Panel>
      </div>
    </>
  );
}
