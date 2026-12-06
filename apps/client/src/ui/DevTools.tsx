import { content } from "@azalea/content";
import { useState } from "react";
import { usePlay } from "../services";
import { Button, TextField } from "./controls";

/** Hours a playtest jumps to most: morning, noon, evening, bedtime, midnight. */
const HOURS = [6, 12, 18, 20, 24] as const;
const PELS = 1000;

/**
 * Dev tools in the world menu (D-086), shown only when the server allows
 * them. Dev text, not in the i18n table: no player ever sees it.
 */
export function DevTools() {
  const tools = usePlay((state) => state.devTools);
  const dev = usePlay((state) => state.dev);
  const [item, setItem] = useState("");
  const [count, setCount] = useState("1");
  if (!tools) return null;

  const give = () => {
    const name = item.trim().toLowerCase();
    const amount = Math.trunc(Number(count));
    if (name === "" || !Number.isFinite(amount) || amount < 1) return;
    dev({
      do: "give",
      item: name.startsWith("item.") ? name : `item.${name}`,
      count: Math.min(amount, 999),
    });
  };

  return (
    <section
      aria-label="Dev tools"
      className="px-frame mt-5 bg-glow-2 p-3 [--frame:var(--color-glow-1)]"
    >
      <h2 className="text-lg font-bold">Dev tools</h2>
      <p className="text-sm opacity-80">Presets finish quests and fill your bag.</p>
      <div className="mt-2 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2">
        {tools.kits.map((kit) => (
          <Button key={kit.id} quiet onClick={() => dev({ do: "kit", kit: kit.id })}>
            {kit.label}
          </Button>
        ))}
      </div>

      <h3 className="mt-3 font-bold">Hour</h3>
      <div className="mt-1 flex flex-wrap gap-2">
        {HOURS.map((hour) => (
          <Button key={hour} quiet onClick={() => dev({ do: "hour", hour })}>
            {`${hour % 24}:00`}
          </Button>
        ))}
      </div>

      <h3 className="mt-3 font-bold">Weather and Pels</h3>
      <div className="mt-1 flex flex-wrap gap-2">
        {content.weathers.map((weather) => (
          <Button
            key={weather.id}
            quiet
            onClick={() => dev({ do: "weather", weather: weather.id })}
          >
            {weather.id.replace("weather.", "")}
          </Button>
        ))}
        <Button quiet onClick={() => dev({ do: "pels", pels: PELS })}>
          {`+${PELS} Pels`}
        </Button>
      </div>

      <h3 className="mt-3 font-bold">Give</h3>
      <form
        className="mt-1 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          give();
        }}
      >
        <div className="min-w-0 flex-1">
          <TextField label="Item id" placeholder="cobblestone" value={item} onChange={setItem} />
        </div>
        <div className="w-20 flex-none">
          <TextField label="Count" inputMode="numeric" value={count} onChange={setCount} />
        </div>
        <Button type="submit" quiet>
          Give
        </Button>
      </form>
    </section>
  );
}
