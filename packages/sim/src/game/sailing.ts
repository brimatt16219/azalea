import { districtBonus } from "./districts";
import { HOME_ZONE } from "@azalea/content";
import type { Balance } from "../context";
import { componentOf, type Draft, type ZoneDraft } from "./draft";
import { reaches } from "./skills";
import { driftLeaves } from "./sky";
import { sailsOf, windOf } from "./torque";
import type { Cell, GameReject, Player, Wind } from "./state";

/**
 * Sailing the home island (v0.5, 5.11, 6.6, D-190): the Helm sets a heading
 * for a neighboring region, and the island arrives at the first 6:00 after the
 * voyage's time is done. The time is in calendar days, which only play and the
 * night skip move (D-007), so banked time never brings it nearer.
 */

type Outcome = GameReject | undefined;

/** The sails on every mast of the home island. */
export function sailArea(draft: Draft): number {
  const home = draft.zone(HOME_ZONE);
  if (!home) return 0;
  let area = 0;
  for (const entity of home.tileEntities.values()) {
    if (componentOf(home.entityDef(entity), "mast")) {
      area += sailsOf(home, { x: entity.x, y: entity.y, z: entity.z });
    }
  }
  // A Helm inside a harbor district sails 5, 10 or 15 percent quicker (v0.8, 5.8). Speed goes
  // with the root of the sail area, so the bonus is read as that much more sail.
  const helm = [...home.tileEntities.values()].find((entity) => entity.def === "te.helm");
  const harbor = helm ? districtBonus(draft, home, "harbor", helm) : 0;
  return area * (1 + harbor) ** 2;
}

/**
 * The game days a voyage of home takes (5.11):
 * `distance / (base x (sails / sailsPer) ^ 0.5 x windMul)`, quicker by
 * Marlow's song, held to `sailDays`. Pure, so the Helm screen shows the same
 * days the host sets.
 */
export function sailDays(
  balance: Pick<Balance, "sky" | "torque">,
  chartOf: (region: string) => readonly [number, number] | undefined,
  from: string,
  to: string,
  area: number,
  wind: Wind,
  song: boolean,
): number {
  const rules = balance.sky;
  const speed =
    rules.sailBase *
    Math.sqrt(area / rules.sailsPer) *
    balance.torque.windMul[wind] *
    (song ? rules.songMul : 1);
  const [fewest, most] = rules.sailDays;
  const a = chartOf(from);
  const b = chartOf(to);
  const distance = a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  const days = speed > 0 ? distance / speed : most;
  return Math.min(most, Math.max(fewest, days));
}

/** The calendar day a voyage set off now arrives on: the first 6:00 after its time. */
export function arriveDayOf(
  balance: Pick<Balance, "time">,
  clock: { day: number; tickOfDay: number },
  days: number,
): number {
  const { ticksPerHour, hoursPerDay } = balance.time;
  const now = clock.day + clock.tickOfDay / (ticksPerHour * hoursPerDay);
  return Math.ceil(now + days - 1e-9);
}

/** The game days a voyage of home to `to` would take now. */
export function voyageDays(draft: Draft, to: string, area = sailArea(draft)): number {
  return sailDays(
    draft.balance,
    (id) => draft.lookups.region(id)?.chart,
    draft.sky.region,
    to,
    area,
    windOf(draft, draft.balance),
    draft.sky.song === true,
  );
}

/** The Helm looked at (D-192): it tells whoever looked how much sail home has. */
export function helmLook(draft: Draft, player: Player, zone: ZoneDraft, cell: Cell): Outcome {
  if (zone.id !== HOME_ZONE) return "wrong_target";
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !componentOf(zone.entityDef(entity), "helm")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  draft.out.push({
    type: "helm",
    profileId: player.profileId,
    x: cell.x,
    y: cell.y,
    z: cell.z,
    sails: sailArea(draft),
  });
  return undefined;
}

/**
 * The Helm (6.6): a heading for a neighboring region starts a voyage of home.
 * A new heading replaces one under way, from where home still is.
 */
export function setHeading(
  draft: Draft,
  player: Player,
  zone: ZoneDraft,
  cell: Cell,
  to: string,
): Outcome {
  if (zone.id !== HOME_ZONE) return "wrong_target";
  const entity = zone.entity(cell.x, cell.y, cell.z);
  if (!entity || !componentOf(zone.entityDef(entity), "helm")) return "wrong_target";
  if (!reaches(draft, player, cell)) return "too_far";
  const here = draft.lookups.region(draft.sky.region);
  if (!draft.lookups.region(to) || to === draft.sky.region) return "not_allowed";
  if (!here?.neighbors.includes(to)) return "too_far";
  const area = sailArea(draft);
  if (area <= 0) return "no_sails";
  const arriveDay = arriveDayOf(draft.balance, draft.clock, voyageDays(draft, to, area));
  const { song, ...rest } = draft.sky;
  void song;
  draft.sky = { ...rest, voyage: { to, arriveDay } };
  draft.out.push({ type: "heading", region: to, arriveDay });
  return undefined;
}

/**
 * At 6:00 (6.6), before the weather is rolled: a voyage whose day has come
 * arrives. Home's region changes, the forecast is dropped so the new region
 * rolls it again, and the drifting islands of the old region go.
 */
export function sailMorning(draft: Draft): boolean {
  const voyage = draft.sky.voyage;
  if (!voyage || draft.clock.day < voyage.arriveDay) return false;
  const from = draft.sky.region;
  const { voyage: done, ...rest } = draft.sky;
  void done;
  draft.sky = { ...rest, region: voyage.to };
  for (const drift of draft.drifting) {
    if (drift.region === from) driftLeaves(draft, drift);
  }
  if (draft.weather.forecast) {
    const { forecast, ...weather } = draft.weather;
    void forecast;
    draft.weather = weather;
  }
  draft.count("sailed", voyage.to);
  draft.out.push({ type: "sailed", region: voyage.to });
  return true;
}
