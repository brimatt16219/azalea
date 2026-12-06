import { usePlay } from "../services";
import { Sprite } from "./sprites";

/**
 * Chat lines floating over whoever said them (owner's request, 2026-12-05).
 * The scene says where each head is on screen; a bubble sits just above it
 * with its tail pointing down. Nothing to press, so nothing hides behind a hover.
 */
export function ChatBubbles() {
  const bubbles = usePlay((state) => state.bubbles);
  const heads = usePlay((state) => state.heads);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Object.entries(bubbles).map(([profileId, { text, id }]) => {
        const head = heads[profileId];
        if (!head) return null;
        return (
          <div
            key={id}
            className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center"
            style={{ left: Math.round(head.x), top: Math.round(head.y) - 4 }}
          >
            <p className="px-frame max-w-48 bg-glow-3 px-2 py-1 text-center text-sm leading-tight break-words [--frame:var(--color-ink-2)]">
              {text}
            </p>
            <Sprite id="ui.chat_bubble_tail" scale={2} className="-mt-px" />
          </div>
        );
      })}
    </div>
  );
}
