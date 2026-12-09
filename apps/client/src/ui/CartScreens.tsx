import { balance, type StringKey } from "@azalea/content";
import type { SyncedStop } from "@azalea/protocol";
import { useState } from "react";
import type { SyncedCart } from "../net/GameConnection";
import { t } from "../i18n";
import { leadOf } from "../game/carts";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import type { RailStation } from "../stores/play";
import { Button, TextField } from "./controls";
import { Sheet } from "./Sheet";

const frame = "px-frame bg-glow-3 [--frame:var(--color-wood-4)]";

/**
 * Carts on screen (docs/26-milestone-v0.5-spec.md, 5.4 and 11.1, D-160):
 * what can be done with a cart, picked from a list that works the same with
 * a finger, a mouse and a pad, and the cart HUD while we ride. The host
 * checks everything.
 */

/** The kind of cart an item sets down. */
function kindOf(item: string) {
  const use = lookups.item(item)?.use;
  return use?.kind === "cart" ? use.cart : undefined;
}

function cartName(item: string): string {
  const name = lookups.item(item)?.name as StringKey | undefined;
  return name ? t(name) : item;
}

/** A Spark engine runs on its battery and a schedule, not a spring (v0.6, 5.7). */
function isSpark(item: string): boolean {
  const use = lookups.item(item)?.use;
  return use?.kind === "cart" && use.spark === true;
}

/** Two carts touch side by side on the same layer, or one layer apart on a slope. */
function touching(a: SyncedCart, b: SyncedCart): boolean {
  return Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy) === 1 && Math.abs(a.cz - b.cz) <= 1;
}

/** A cart and what can be done with it: ride, push, wind, fill, hook up, unhook or pick up. */
export function CartScreen() {
  const panel = usePlay((state) => state.panel);
  const carts = usePlay((state) => state.carts);
  const close = usePlay((state) => state.close);
  const cartOp = usePlay((state) => state.cartOp);
  const cartVerb = usePlay((state) => state.cartVerb);
  const held = usePlay((state) => state.inventory[state.selected] ?? null);
  const id = panel?.kind === "cart" ? panel.cart : null;
  const cart = carts.find((one) => one.id === id);
  const kind = cart ? kindOf(cart.item) : undefined;
  const open = usePlay((state) => state.open);
  if (!cart || !kind) {
    return (
      <Sheet title={t("ui.cart.title")} onClose={close}>
        <p className="mt-2 text-sm text-ink-2">{t("ui.cart.gone")}</p>
      </Sheet>
    );
  }
  const cell = { x: cart.cx, y: cart.cy, z: cart.cz };
  const seats = balance.carts[kind].seats;
  const spark = isSpark(cart.item);
  const still = cart.speed === 0;
  const coupled = cart.behind !== null || carts.some((one) => one.behind === cart.id);
  const near = carts.filter((one) => one.id !== cart.id && touching(cart, one));
  const act = (run: () => void) => () => {
    run();
    close();
  };

  return (
    <Sheet title={cartName(cart.item)} onClose={close}>
      <p className="mt-2 text-sm text-ink-2">
        {t(spark ? "ui.cart.about.spark" : (`ui.cart.about.${kind}` as StringKey))}
      </p>
      {kind === "engine" && !spark ? (
        <p className="mt-1 text-sm" role="status">
          {t("ui.cart.wind", { wind: Math.round((100 * cart.wind) / balance.carts.spring) })}
        </p>
      ) : null}
      {spark ? <EngineStatus cart={cart} /> : null}
      <div className="mt-3 flex flex-col gap-2">
        {seats > 0 ? (
          <Button
            disabled={cart.riders.length >= seats}
            onClick={act(() => cartOp({ op: "board", cart: cart.id }))}
          >
            {t("ui.cart.board", { free: seats - cart.riders.length })}
          </Button>
        ) : null}
        {kind === "hand" && !coupled ? (
          <Button onClick={act(() => cartOp({ op: "push", cart: cart.id }))}>
            {t("ui.cart.push")}
          </Button>
        ) : null}
        {spark ? (
          <Button onClick={() => open({ kind: "schedule", cart: cart.id })}>
            {t("ui.rails.schedule")}
          </Button>
        ) : null}
        {kind === "engine" && still && !spark ? (
          <Button quiet onClick={() => cartVerb("work", cell)}>
            {t("ui.cart.crank")}
          </Button>
        ) : null}
        {kind === "cargo" && still && held ? (
          <Button quiet onClick={() => cartVerb("deposit", cell)}>
            {t("ui.cart.putIn")}
          </Button>
        ) : null}
        {still
          ? near.map((other) => (
              <Button
                key={other.id}
                quiet
                onClick={act(() => cartOp({ op: "couple", ...leadOf(carts, cart, other) }))}
              >
                {t("ui.cart.couple", { name: cartName(other.item) })}
              </Button>
            ))
          : null}
        {cart.behind !== null && still ? (
          <Button quiet onClick={act(() => cartOp({ op: "uncouple", cart: cart.id }))}>
            {t("ui.cart.uncouple")}
          </Button>
        ) : null}
        {still && !coupled && cart.riders.length === 0 ? (
          <Button quiet onClick={act(() => cartVerb("collect", cell))}>
            {t("ui.cart.pickUp")}
          </Button>
        ) : null}
      </div>
    </Sheet>
  );
}

/** The cart HUD while we ride (11.1): speed, an engine's wind, the next switch and a way off. */
export function CartBar() {
  const ride = usePlay((state) => state.ride);
  const cartOp = usePlay((state) => state.cartOp);
  const device = usePlay((state) => state.device);
  if (!ride) return null;
  return (
    <div role="status" className={`${frame} flex w-60 flex-col gap-1 px-2 py-1 text-sm`}>
      <p className="font-bold">{cartName(ride.item)}</p>
      <p>{t("ui.cart.speed", { speed: ride.speed.toFixed(1) })}</p>
      {ride.wind !== null ? (
        <div className="h-[8px] bg-wood-2" aria-label={t("ui.cart.wind", { wind: ride.wind })}>
          <div className="h-full bg-sky-3" style={{ width: `${ride.wind}%` }} />
        </div>
      ) : null}
      {ride.next ? (
        <p>{t(ride.next === "branch" ? "ui.cart.nextBranch" : "ui.cart.nextStraight")}</p>
      ) : null}
      {ride.driver ? (
        <p className="text-ink-2">
          {t(
            device === "touch"
              ? "ui.cart.driveTouch"
              : device === "gamepad"
                ? "ui.cart.drivePad"
                : "ui.cart.driveKeys",
          )}
        </p>
      ) : null}
      <Button quiet className="pointer-events-auto" onClick={() => cartOp({ op: "leave" })}>
        {t("ui.cart.leave")}
      </Button>
    </div>
  );
}

/** Where a stop is, by its station's name or its cell. */
function stopName(stations: readonly RailStation[], stop: { x: number; y: number; z: number }) {
  const found = stations.find((one) => one.x === stop.x && one.y === stop.y && one.z === stop.z);
  return found?.name || t("ui.rails.unnamed", { x: stop.x, y: stop.y });
}

/** A Spark engine's battery, the stop it heads for and why it stands. */
function EngineStatus({ cart }: { cart: SyncedCart }) {
  const railStations = usePlay((state) => state.railStations);
  const stops = cart.schedule ?? [];
  // The host leaves out a stop of 0.
  const next = stops[cart.stop ?? 0];
  const charge = Math.round((100 * (cart.charge ?? 0)) / balance.rails.battery);
  return (
    <div className="mt-1 flex flex-col gap-1 text-sm" role="status">
      <div className="h-[8px] bg-wood-2" aria-label={t("ui.rails.charge", { charge })}>
        <div className="h-full bg-glow-4" style={{ width: `${charge}%` }} />
      </div>
      <p>{t("ui.rails.charge", { charge })}</p>
      {next ? (
        <p>
          {t(cart.why === "stop" ? "ui.rails.at" : "ui.rails.heading", {
            name: stopName(railStations(), next),
          })}
        </p>
      ) : null}
      {cart.why ? <p className="text-ink-2">{t(`ui.rails.why.${cart.why}` as StringKey)}</p> : null}
      {stops.length === 0 ? <p className="text-ink-2">{t("ui.rails.noStops")}</p> : null}
    </div>
  );
}

const WAITS: readonly SyncedStop["wait"][] = ["seconds", "full", "empty", "time", "signal"];

/** How long a stop's wait is set for, by its kind: seconds, or an hour of the day. */
function waitRange(wait: SyncedStop["wait"]): { min: number; max: number; first: number } | null {
  if (wait === "seconds") return { min: 1, max: balance.rails.waitMost, first: 10 };
  if (wait === "time") return { min: 0, max: 23, first: 8 };
  return null;
}

/**
 * A Spark engine's schedule (v0.6, 11.1): up to 8 stops in order, each a
 * station and a wait, picked from lists and steppers that work the same with a
 * finger, a mouse and a pad. Nothing is sent until Save, and the host checks
 * every stop.
 */
export function ScheduleScreen() {
  const panel = usePlay((state) => state.panel);
  const carts = usePlay((state) => state.carts);
  const close = usePlay((state) => state.close);
  const open = usePlay((state) => state.open);
  const railStations = usePlay((state) => state.railStations);
  const setSchedule = usePlay((state) => state.setSchedule);
  const id = panel?.kind === "schedule" ? panel.cart : null;
  const cart = carts.find((one) => one.id === id);
  const [stops, setStops] = useState<SyncedStop[] | null>(null);
  const [adding, setAdding] = useState(false);
  if (!cart) {
    return (
      <Sheet title={t("ui.rails.schedule")} onClose={close}>
        <p className="mt-2 text-sm text-ink-2">{t("ui.cart.gone")}</p>
      </Sheet>
    );
  }
  const list = stops ?? cart.schedule ?? [];
  const stations = railStations();
  const change = (i: number, stop: SyncedStop | null) =>
    setStops(list.flatMap((one, j) => (j !== i ? [one] : stop ? [stop] : [])));
  const move = (i: number, by: -1 | 1) => {
    const next = [...list];
    const [one] = next.splice(i, 1);
    if (one) next.splice(i + by, 0, one);
    setStops(next);
  };
  const back = () => open({ kind: "cart", cart: cart.id });

  return (
    <Sheet title={t("ui.rails.schedule")} onClose={back}>
      <p className="mt-2 text-sm text-ink-2">{t("ui.rails.scheduleAbout")}</p>
      <ol className="mt-3 flex flex-col gap-3">
        {list.map((stop, i) => {
          const range = waitRange(stop.wait);
          const n = stop.n ?? range?.first ?? 0;
          const kindAt = WAITS.indexOf(stop.wait);
          return (
            <li key={i} className={`${frame} flex flex-col gap-2 p-2`}>
              <p className="font-bold">
                {i + 1}. {stopName(stations, stop)}
              </p>
              <Button
                quiet
                onClick={() => {
                  const wait = WAITS[(kindAt + 1) % WAITS.length] ?? "seconds";
                  const next = waitRange(wait);
                  change(i, {
                    x: stop.x,
                    y: stop.y,
                    z: stop.z,
                    wait,
                    ...(next ? { n: next.first } : {}),
                  });
                }}
              >
                {t(`ui.rails.wait.${stop.wait}` as StringKey, { n })}
              </Button>
              {range ? (
                <div className="flex items-center gap-2">
                  <Button
                    disabled={n <= range.min}
                    onClick={() =>
                      change(i, { ...stop, n: n - (stop.wait === "seconds" && n > 10 ? 5 : 1) })
                    }
                  >
                    -
                  </Button>
                  <span className="min-w-20 text-center">
                    {stop.wait === "time"
                      ? t("ui.rails.hour", { n })
                      : t("ui.rails.seconds", { n })}
                  </span>
                  <Button
                    disabled={n >= range.max}
                    onClick={() =>
                      change(i, {
                        ...stop,
                        n: Math.min(range.max, n + (stop.wait === "seconds" && n >= 10 ? 5 : 1)),
                      })
                    }
                  >
                    +
                  </Button>
                </div>
              ) : null}
              <div className="flex gap-2">
                <Button quiet disabled={i === 0} onClick={() => move(i, -1)}>
                  {t("ui.rails.up")}
                </Button>
                <Button quiet disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                  {t("ui.rails.down")}
                </Button>
                <Button quiet onClick={() => change(i, null)}>
                  {t("ui.rails.remove")}
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      {adding ? (
        <div className="mt-3 flex flex-col gap-2">
          {stations.length === 0 ? (
            <p className="text-sm text-ink-2">{t("ui.rails.noStations")}</p>
          ) : (
            stations.map((station) => (
              <Button
                key={`${station.x},${station.y},${station.z}`}
                quiet
                onClick={() => {
                  setStops([
                    ...list,
                    { x: station.x, y: station.y, z: station.z, wait: "seconds", n: 10 },
                  ]);
                  setAdding(false);
                }}
              >
                {station.name || t("ui.rails.unnamed", { x: station.x, y: station.y })}
                {station.charging ? ` (${t("ui.rails.charges")})` : ""}
              </Button>
            ))
          )}
        </div>
      ) : (
        <Button
          quiet
          className="mt-3"
          disabled={list.length >= balance.rails.stops}
          onClick={() => setAdding(true)}
        >
          {t("ui.rails.addStop")}
        </Button>
      )}
      <div className="mt-4 flex gap-2">
        <Button
          disabled={stops === null}
          onClick={() => {
            setSchedule(cart.id, list);
            back();
          }}
        >
          {t("ui.rails.save")}
        </Button>
        <Button quiet onClick={back}>
          {t("ui.rails.cancel")}
        </Button>
      </div>
    </Sheet>
  );
}

/** A station's sign (v0.6, 11.1): its name, which schedules and passengers read. */
export function StationScreen() {
  const panel = usePlay((state) => state.panel);
  const close = usePlay((state) => state.close);
  const railStations = usePlay((state) => state.railStations);
  const nameStation = usePlay((state) => state.nameStation);
  const cell = panel?.kind === "railStation" ? panel.cell : null;
  const station = railStations().find(
    (one) => cell && one.x === cell.x && one.y === cell.y && one.z === cell.z,
  );
  const [name, setName] = useState<string | null>(null);
  if (!station) return null;
  const value = name ?? station.name;
  return (
    <Sheet
      title={t(station.charging ? "ui.rails.chargingStation" : "ui.rails.station")}
      onClose={close}
    >
      <p className="mt-2 text-sm text-ink-2">
        {t(station.charging ? "ui.rails.chargingAbout" : "ui.rails.stationAbout")}
      </p>
      <div className="mt-3">
        <TextField
          label={t("ui.rails.name")}
          placeholder={t("ui.rails.unnamed", { x: station.x, y: station.y })}
          value={value}
          maxLength={balance.rails.nameLength}
          onChange={setName}
        />
      </div>
      <div className="mt-3 flex gap-2">
        <Button
          disabled={name === null || name === station.name}
          onClick={() => {
            nameStation(value.trim());
            close();
          }}
        >
          {t("ui.rails.save")}
        </Button>
        <Button quiet onClick={close}>
          {t("ui.rails.cancel")}
        </Button>
      </div>
    </Sheet>
  );
}
