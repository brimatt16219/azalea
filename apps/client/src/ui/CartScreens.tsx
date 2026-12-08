import { balance, type StringKey } from "@azalea/content";
import type { SyncedCart } from "../net/GameConnection";
import { t } from "../i18n";
import { lookups } from "../net/WorldMirror";
import { usePlay } from "../services";
import { Button } from "./controls";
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

/** Two carts touch side by side on the same layer, or one layer apart on a slope. */
function touching(a: SyncedCart, b: SyncedCart): boolean {
  return Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy) === 1 && Math.abs(a.cz - b.cz) <= 1;
}

/**
 * Which of two touching carts would lead once they are hooked up: an engine
 * always leads, and a cart already in a train is joined at its tail.
 */
export function leadOf(
  carts: readonly SyncedCart[],
  cart: SyncedCart,
  other: SyncedCart,
): { cart: number; other: number } {
  const pulled = (one: SyncedCart) =>
    one.behind !== null || carts.some((each) => each.behind === one.id);
  const otherLeads =
    kindOf(other.item) === "engine" ||
    (kindOf(cart.item) !== "engine" && pulled(other) && !pulled(cart));
  return otherLeads ? { cart: other.id, other: cart.id } : { cart: cart.id, other: other.id };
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
  if (!cart || !kind) {
    return (
      <Sheet title={t("ui.cart.title")} onClose={close}>
        <p className="mt-2 text-sm text-ink-2">{t("ui.cart.gone")}</p>
      </Sheet>
    );
  }
  const cell = { x: cart.cx, y: cart.cy, z: cart.cz };
  const seats = balance.carts[kind].seats;
  const still = cart.speed === 0;
  const coupled = cart.behind !== null || carts.some((one) => one.behind === cart.id);
  const near = carts.filter((one) => one.id !== cart.id && touching(cart, one));
  const act = (run: () => void) => () => {
    run();
    close();
  };

  return (
    <Sheet title={cartName(cart.item)} onClose={close}>
      <p className="mt-2 text-sm text-ink-2">{t(`ui.cart.about.${kind}` as StringKey)}</p>
      {kind === "engine" ? (
        <p className="mt-1 text-sm" role="status">
          {t("ui.cart.wind", { wind: Math.round((100 * cart.wind) / balance.carts.spring) })}
        </p>
      ) : null}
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
        {kind === "engine" && still ? (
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
