import type { Head } from "../bus";
import { usePlay } from "../services";
import { Sprite } from "./sprites";

/**
 * What floats over each player (owner's request, 2026-12-05; issues #172,
 * #173, #183). The scene says where each head is on screen. From the head
 * up: their name, their hearts for a while after they change, then their
 * chat lines, the oldest on top. One column per player, so nothing overlaps.
 * Nothing to press, so nothing hides behind a hover.
 */
export function ChatBubbles() {
  const bubbles = usePlay((state) => state.bubbles);
  const heads = usePlay((state) => state.heads);
  const heartsShown = usePlay((state) => state.heartsShown);
  // Our own name only matters once someone else can see it next to theirs.
  const together = Object.keys(heads).length > 1;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Object.entries(heads).map(([profileId, head]) => {
        const lines = bubbles[profileId] ?? [];
        const named = head.name !== "" && (!head.self || together);
        const hearts = heartsShown[profileId] === true && head.hearts !== undefined;
        if (!named && !hearts && lines.length === 0) return null;
        return (
          <div
            key={profileId}
            className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center gap-1"
            style={{ left: Math.round(head.x), top: Math.round(head.y) - 2 }}
          >
            {lines.map(({ text, id }, index) => (
              <div key={id} className="flex flex-col items-center">
                <p className="px-frame max-w-48 bg-glow-3 px-2 py-1 text-center text-sm leading-tight break-words [--frame:var(--color-ink-2)]">
                  {text}
                </p>
                {index === lines.length - 1 && (
                  <Sprite id="ui.chat_bubble_tail" scale={2} className="-mt-px" />
                )}
              </div>
            ))}
            {hearts && <Hearts head={head} />}
            {named && (
              <p className="bg-ink-1/70 px-1 text-xs leading-tight text-glow-3">{head.name}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A player's hearts as a row, full for what is left and empty for the rest. */
function Hearts({ head }: { head: Head }) {
  const left = head.hearts ?? 0;
  const max = Math.max(left, head.maxHearts ?? left);
  return (
    <div className="flex flex-wrap justify-center gap-px" style={{ maxWidth: "10rem" }}>
      {Array.from({ length: max }, (_, i) => (
        <Sprite key={i} id={i < left ? "ui.mark.heart_full" : "ui.mark.heart_empty"} scale={1} />
      ))}
    </div>
  );
}
