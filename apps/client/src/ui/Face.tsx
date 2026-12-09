import { frameStyle } from "../atlas";
import type { CharacterLook } from "../game/looks";
import { FACE_CROP, faceFrames } from "./minimapIcons";
import { useAtlas } from "./sprites";

/**
 * A face for the atlas (issue #249, D-306): the head of a character, cut
 * from its own body, outfit and hair frames, at a whole-number scale.
 */
export function Face({
  look,
  scale,
  className = "",
  at,
}: {
  look: CharacterLook;
  scale: number;
  className?: string;
  /** Where it sits over a map, in pixels; left out, it flows in line. */
  at?: { left: number; top: number } | undefined;
}) {
  const atlas = useAtlas();
  if (!atlas) return null;
  return (
    <span
      aria-hidden
      className={`pixelated pointer-events-none block shrink-0 overflow-hidden ${at ? "absolute" : "relative"} ${className}`}
      style={{ width: FACE_CROP.w * scale, height: FACE_CROP.h * scale, ...at }}
    >
      {faceFrames(look).map((name) => {
        const frame = atlas.frames[name];
        if (!frame) return null;
        return (
          <span
            key={name}
            className="absolute block"
            style={{
              ...frameStyle(atlas, frame, scale),
              left: -FACE_CROP.x * scale,
              top: -FACE_CROP.y * scale,
            }}
          />
        );
      })}
    </span>
  );
}
