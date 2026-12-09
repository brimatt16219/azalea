import type { GameLookups } from "@azalea/sim";
import { cartSpot, stateTrackView, type ZoneState } from "@azalea/sim";
import { packSchedule } from "@azalea/protocol";
import type { SyncCart } from "./transport";

/**
 * Carts as clients see them (v0.5, 5.4, D-199). Every number that changes as a
 * cart rolls is rounded to what a screen can show (a hundredth of a tile or of
 * a cell's length, a tenth of a wind), so a rolling cart sends a few short digits
 * on each patch and not seventeen.
 */
const round = (n: number, per = 100) => Math.round(n * per) / per;

/** Every cart of every zone, as its synced record. */
export function cartRecords(
  zones: Readonly<Record<string, ZoneState>>,
  lookups: GameLookups,
): Map<string, SyncCart> {
  const carts = new Map<string, SyncCart>();
  for (const [zoneId, zone] of Object.entries(zones)) {
    if (!zone.carts?.length) continue;
    const view = stateTrackView(zone, (id) => lookups.tileEntityDef(id));
    for (const cart of zone.carts) {
      const spot = cartSpot(view, cart);
      carts.set(`${zoneId}:${cart.id}`, {
        zoneId,
        item: cart.item,
        x: round(spot.x),
        y: round(spot.y),
        h: round(spot.h),
        cx: cart.x,
        cy: cart.y,
        cz: cart.z,
        from: cart.from,
        t: round(cart.t),
        speed: round(cart.speed),
        wind: round(cart.wind, 10),
        behind: cart.behind ?? -1,
        riders: cart.riders.join(","),
        throttle: cart.throttle,
        charge: cart.charge === undefined ? -1 : Math.floor(cart.charge),
        schedule: packSchedule(cart.schedule ?? []),
        stop: cart.stop ?? 0,
        why: cart.why ?? "",
      });
    }
  }
  return carts;
}
