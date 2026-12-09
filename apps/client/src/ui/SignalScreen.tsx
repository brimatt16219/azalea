import { balance, content, type ItemId, type StringKey } from "@azalea/content";
import { componentOf } from "@azalea/sim";
import { t } from "../i18n";
import { signalSettings } from "../game/aim";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Button } from "./controls";
import { ItemSlot } from "./ItemSlot";
import { Sheet } from "./Sheet";

/** A row with a number and a minus and plus button, the same on every device. */
function Stepper(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  onSet: (value: number) => void;
}) {
  const { label, value, min, max, onSet } = props;
  return (
    <div className="flex items-center gap-2">
      <Button disabled={value <= min} onClick={() => onSet(value - 1)}>
        -
      </Button>
      <span className="min-w-28 text-center">{label}</span>
      <Button disabled={value >= max} onClick={() => onSet(value + 1)}>
        +
      </Button>
    </div>
  );
}

/**
 * A signal piece's settings (v0.6, 11.1): one row each, for a compare gate's
 * mode, a timer's period, a counter's target, an item sensor's item and
 * count, a clock's hours, a weather sensor's weather and a note block's note.
 */
export function SignalScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const piece = usePlay((state) => state.signalPiece);
  const held = usePlay((state) => state.inventory[state.selected]?.item ?? null);
  const set = usePlay((state) => state.signalSet);
  const tileEntityAt = usePlay((state) => state.tileEntityAt);
  if (panel?.kind !== "signal") return null;
  const def = lookups.tileEntityDef(tileEntityAt(panel.cell) ?? "");
  const signal = componentOf(def, "signal");
  if (!def || !signal) return null;
  const settings = piece?.settings ?? {};
  const rules = balance.signals;
  const rows = signalSettings(signal);
  const nameOf = (item: string) => {
    const one = lookups.item(item);
    return one ? t(one.name as StringKey) : item;
  };

  return (
    <Sheet title={t(def.name as StringKey)} onClose={close}>
      <p className="text-ink-2">{t("ui.signal.value", { n: piece?.value ?? 0 })}</p>
      {rows.includes("mode") && (
        <section aria-label={t("ui.signal.mode")} className="mt-3 flex flex-wrap gap-2">
          {(["greater", "equal", "subtract"] as const).map((mode) => (
            <Button
              key={mode}
              quiet={(settings.mode ?? "greater") !== mode}
              onClick={() => set({ mode })}
            >
              {t(`ui.signal.mode.${mode}`)}
            </Button>
          ))}
        </section>
      )}
      {rows.includes("period") && (
        <section className="mt-3">
          <Stepper
            label={t("ui.signal.period", { n: settings.period ?? rules.periodDefault })}
            value={settings.period ?? rules.periodDefault}
            min={rules.period[0]}
            max={rules.period[1]}
            onSet={(period) => set({ period })}
          />
        </section>
      )}
      {rows.includes("target") && (
        <section className="mt-3">
          <Stepper
            label={t("ui.signal.target", { n: settings.target ?? rules.targetDefault })}
            value={settings.target ?? rules.targetDefault}
            min={1}
            max={rules.targetMax}
            onSet={(target) => set({ target })}
          />
        </section>
      )}
      {rows.includes("item") && (
        <section aria-label={t("ui.signal.item")} className="mt-3">
          <h2 className="text-sm text-ink-2">{t("ui.signal.item")}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {settings.item && (
              <ItemSlot index={1} scale={2} stack={{ item: settings.item, count: 1 }} />
            )}
            <span>{settings.item ? nameOf(settings.item) : t("ui.signal.itemNone")}</span>
            <Button quiet disabled={!held} onClick={() => held && set({ item: held as ItemId })}>
              {t("ui.signal.itemHeld")}
            </Button>
          </div>
          <div className="mt-2">
            <Stepper
              label={t("ui.signal.count", { n: settings.count ?? 1 })}
              value={settings.count ?? 1}
              min={1}
              max={rules.countMax}
              onSet={(count) => set({ count })}
            />
          </div>
        </section>
      )}
      {rows.includes("hours") && (
        <section className="mt-3 flex flex-col gap-2">
          {[0, 1].map((end) => {
            const hours = settings.hours ?? rules.hoursDefault;
            const value = hours[end] ?? 0;
            return (
              <Stepper
                key={end}
                label={t(end === 0 ? "ui.signal.from" : "ui.signal.until", { n: value })}
                value={value}
                min={0}
                max={23}
                onSet={(next) =>
                  set({ hours: end === 0 ? [next, hours[1] ?? 0] : [hours[0] ?? 0, next] })
                }
              />
            );
          })}
        </section>
      )}
      {rows.includes("weather") && (
        <section aria-label={t("ui.signal.weather")} className="mt-3 flex flex-wrap gap-2">
          {content.weathers.map((weather) => (
            <Button
              key={weather.id}
              quiet={settings.weather !== weather.id}
              onClick={() => set({ weather: weather.id })}
            >
              {t(weather.name as StringKey)}
            </Button>
          ))}
        </section>
      )}
      {rows.includes("note") && (
        <section className="mt-3">
          <Stepper
            label={t("ui.signal.note", { n: settings.note ?? 0 })}
            value={settings.note ?? 0}
            min={0}
            max={rules.notes}
            onSet={(note) => set({ note })}
          />
        </section>
      )}
    </Sheet>
  );
}

/** The probe's reading (5.5): every piece of the network, its value and a gate's inputs. */
export function ProbeScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  if (panel?.kind !== "probe") return null;
  return (
    <Sheet title={t("ui.probe.title")} onClose={close}>
      {panel.pieces.length === 0 && <p className="text-ink-2">{t("ui.probe.empty")}</p>}
      <ul className="flex flex-col gap-1">
        {panel.pieces.map((piece) => {
          const def = lookups.tileEntityDef(piece.def);
          return (
            <li
              key={`${piece.x},${piece.y},${piece.z}`}
              className="flex items-center justify-between gap-3"
            >
              <span>{def ? t(def.name as StringKey) : piece.def}</span>
              <span className="text-ink-2">
                {piece.inputs.length > 0 &&
                  t("ui.probe.inputs", {
                    list: piece.inputs
                      .map((one) => (one === null ? t("ui.probe.none") : String(one)))
                      .join(" "),
                  })}
              </span>
              <span className="w-8 text-right text-lg">{piece.value}</span>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
