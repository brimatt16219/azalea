import { PASS_BUDGET, passOverBudget, runPassChecks } from "./checks";
import { BUDGET, fastestOf, overBudget, runLoad, type LoadReport } from "./run";
import { V04_BUDGET, runV04Checks, v04OverBudget } from "./v04";
import { V05_BUDGET, runV05Checks, v05OverBudget } from "./v05";
import { V06_BUDGET, runV06Checks, v06OverBudget } from "./v06";
import { V07_BUDGET, runV07Checks, v07OverBudget } from "./v07";
import { V08_BUDGET, V08_SCENES, runV08Checks, v08OverBudget } from "./v08";
import { V09_BUDGET, V09_SCENES, runV09Checks, v09OverBudget } from "./v09";

/**
 * The load script of the v0.1 spec (14): 8 bots walking, breaking and placing
 * for 10 minutes of game time on one host. Ticks run back to back, so it
 * takes seconds, and each tick is timed on its own.
 *
 * It runs on the full island of the v0.2 and v0.3 specs (14, and 8 of v0.3:
 * bots also ship, cook, eat and fish) unless asked for the bare starter
 * island, and also times one banked hour of catch-up there, the 6:00 pass on
 * a busy farm, and finding a big kitchen and a greenhouse.
 *
 * On the full island four of the eight bots fight 24 creatures in the docked
 * Hollow Burrow while four stay home (v0.4 spec, 14), and the v0.4 scenes
 * are timed after it: a field job, a cafe, a festival, building a dungeon
 * and the draughts villager. The run is made three times with the same seed
 * and each tick is taken at its fastest, so a busy machine does not decide it.
 *
 * The full island also has a Torque line of 40 machines and two trains on a
 * loop (v0.5 spec, 14), and the v0.5 scenes follow: a Torque network solved,
 * 8 trains with what they cost a client, a contraption, the largest island
 * built, a voyage set off and the Eddy's busiest wave.
 *
 * It also has a Spark base (a Steam Turbine, 20 Spark machines with the ore
 * ladder, 10 extractors, a signal network of 60 pieces) and two scheduled
 * trains (v0.6 spec, 14), and the v0.6 scenes follow: a Spark network of 300
 * pieces solved, a signal pass of 200 pieces, 40 extractors, 4 scheduled
 * trains with villagers riding and the Silent Foundry built.
 *
 * And it has a flower farm (40 generating flowers, 8 spreaders, a pool and 6
 * functional flowers over the field) and a ritual circle where thaumium is
 * infused every game hour (v0.7 spec, 14), and the v0.7 scenes follow: a
 * Nectar network of 100 flowers and 20 spreaders solved, 60 functional
 * flowers at work, the research puzzle and the lectern's offers, the Thaum
 * Core's infusion and Wisteria Reach built.
 *
 * Its v0.9 corner is a Font at tier 3, a Starlight field, a crew of four
 * golems on the field and two spell turrets (v0.9 spec, 14), and the v0.9
 * scenes follow: 24 golems at work and a banked hour of them, a Starlight
 * network of 40 collectors and 20 lenses, checkTrace and skyTonight, and 8
 * players fighting with foci. Starwatch is built with every island zone.
 *
 *   pnpm load                 the full run
 *   pnpm load --seconds 60    a shorter one
 *   pnpm load --runs 1        once
 *   pnpm load --starter       on the bare starter island
 */
const arg = (name: string, fallback: number): number => {
  const at = process.argv.indexOf(`--${name}`);
  const value = at >= 0 ? Number(process.argv[at + 1]) : fallback;
  if (!Number.isFinite(value) || value <= 0) throw new Error(`--${name} needs a number above 0`);
  return value;
};

const runs: LoadReport[] = [];
for (let run = 0; run < arg("runs", 3); run++) {
  runs.push(
    await runLoad({
      bots: arg("bots", 8),
      seconds: arg("seconds", 600),
      seed: arg("seed", 7),
      clock: () => performance.now(),
      island: process.argv.includes("--starter") ? "starter" : "full",
    }),
  );
}
const report = fastestOf(runs);

const { tickMs } = report;
console.log(`${report.bots} bots, ${report.ticks} ticks (${report.ticks / 20} s of game time)`);
console.log(
  `tick: mean ${tickMs.mean.toFixed(3)} ms, 99th percentile ${tickMs.p99.toFixed(3)} ms, worst ${tickMs.worst.toFixed(3)} ms` +
    ` (budget: mean ${BUDGET.perf.meanTickMs} ms, worst ${BUDGET.perf.worstTickMs} ms),` +
    ` the first second's worst ${tickMs.firstSecondWorst.toFixed(3)} ms (warm-up, not budgeted)`,
);
console.log(
  `network: at most ${report.kbPerClientSecond.toFixed(2)} KB a second per client (budget ${BUDGET.perf.kbPerClientSecond} KB)`,
);
console.log(`blocks broken ${report.broken}, placed ${report.placed}, saves ${report.saves}`);
console.log(`refused: ${JSON.stringify(report.refused)}`);
if (report.island) {
  const { machines, crops, nets, villagers, kitchen, sprinklers, torque, trains } = report.island;
  console.log(
    `island: ${machines} machines, ${crops} crops, ${nets} nets, ${villagers} villagers,` +
      ` a kitchen of ${kitchen}, ${sprinklers} sprinklers, ${torque} on Torque, ${trains} trains`,
  );
  const { spark, extractors, signals, scheduled } = report.island;
  console.log(
    `Spark base: ${spark} machines on Spark, ${extractors} extractors, ${signals} signal pieces,` +
      ` ${scheduled} scheduled trains`,
  );
  if (report.sparkBase) {
    const { made, ducted, stops, lit } = report.sparkBase;
    console.log(`it did: ${made} made, ${ducted} ducted, ${stops} stops, the lamp at ${lit}`);
  }
  const { magicFlowers, spreaders, functional, altars } = report.island;
  console.log(
    `flower farm: ${magicFlowers} generating flowers, ${spreaders} spreaders, ${functional} functional, ${altars} altar`,
  );
  if (report.magic) {
    const { harvests, infusions, share } = report.magic;
    console.log(`it did: ${harvests} harvested by daisies, ${infusions} infusions, share ${share}`);
  }
  const { apiaries, sticks, workshops } = report.island;
  console.log(`life corner: ${apiaries} apiaries, ${sticks} crop sticks, ${workshops} workshops`);
  if (report.life) {
    console.log(`it did: ${report.life.cycles} queen cycles, ${report.life.canned} canned`);
  }
  const { fontTier, collectors, golems, turrets } = report.island;
  console.log(
    `deep corner: a Font at tier ${fontTier}, ${collectors} collectors, ${golems} golems, ${turrets} turrets`,
  );
  if (report.deep) {
    const { golemJobs, turretCasts, starlight, fontTier: tier } = report.deep;
    console.log(
      `it did: ${golemJobs} golem steps, ${turretCasts} turret casts, ${Math.round(starlight)} Starlight stored, the Font at tier ${tier}`,
    );
  }
  const { shipped, cooked, eaten, casts, caught } = report.jobs;
  console.log(
    `jobs: ${shipped} shipped, ${cooked} cooked, ${eaten} eaten, ${casts} casts, ${caught} caught`,
  );
}
if (report.trainTiles > 0) {
  console.log(`trains: ${report.trainTiles.toFixed(0)} cart tiles run`);
}
if (report.creatures.peak > 0) {
  console.log(
    `dungeon: ${report.creatures.peak} creatures at most, ${report.creatures.mean.toFixed(1)} on a mean tick`,
  );
}
console.log(
  `banked hour: ${report.bankedHourMs.toFixed(1)} ms (budget ${BUDGET.perf.bankedHourMs} ms)`,
);

const pass = runPassChecks(() => performance.now());
console.log(
  `6:00 pass with 4 full crates, 30 sprinklers and 200 crops: ${pass.morningMs.toFixed(2)} ms (budget ${PASS_BUDGET.morningMs} ms)`,
);
console.log(
  `found: a kitchen of 40 in ${pass.kitchenMs.toFixed(2)} ms, a 12x12 greenhouse in ${pass.greenhouseMs.toFixed(2)} ms` +
    ` (budget ${PASS_BUDGET.findMs} ms each, kept: ${pass.kitchenKept && pass.greenhouseKept ? "yes" : "no"})`,
);

const v04 = runV04Checks(() => performance.now());
const scene = (name: string, times: { meanMs: number; worstMs: number }) =>
  console.log(
    `${name}: tick mean ${times.meanMs.toFixed(3)} ms, worst ${times.worstMs.toFixed(3)} ms` +
      ` (budget ${V04_BUDGET.meanTickMs} ms and ${V04_BUDGET.worstTickMs} ms)`,
  );
scene(`a field job on 40 crops (${v04.did.harvested} harvested)`, v04.field);
scene(`a cafe with 8 guests (${v04.did.served} served)`, v04.cafe);
scene(`Sprout Day's hunt, 8 players and 12 villagers (${v04.did.pods} pods found)`, v04.festival);
console.log(
  `the Hollow Burrow (${v04.dungeonRooms} rooms) built in ${v04.dungeonMs.toFixed(2)} ms` +
    ` (budget ${V04_BUDGET.dungeonMs} ms for 10 rooms)`,
);
console.log(
  `the draughts villager answers in ${v04.draughtsMs.toFixed(2)} ms at most over ${v04.did.moves} moves` +
    ` (budget ${V04_BUDGET.draughtsMs} ms)`,
);

const v05 = runV05Checks(() => performance.now());
const scene5 = (name: string, times: { meanMs: number; worstMs: number }) =>
  console.log(
    `${name}: tick mean ${times.meanMs.toFixed(3)} ms, worst ${times.worstMs.toFixed(3)} ms` +
      ` (budget ${V05_BUDGET.meanTickMs} ms and ${V05_BUDGET.worstTickMs} ms)`,
  );
console.log(
  `a Torque network of 200 pieces solved in ${v05.torqueMs.toFixed(2)} ms (budget ${V05_BUDGET.torqueMs} ms)`,
);
scene5(`8 trains of 4 carts (${v05.did.tiles} tiles run)`, v05.trains);
console.log(
  `carts cost a client ${v05.cartKBs.toFixed(2)} KB/s (budget ${V05_BUDGET.cartKBs} KB/s)`,
);
const moves = v05.did.moved === 1 ? "1 move" : `${v05.did.moved} moves`;
scene5(`a 64-cell contraption (${moves})`, v05.contraption);
console.log(`its pull: ${v05.pullMs.toFixed(2)} ms (budget ${V05_BUDGET.worstTickMs} ms)`);
console.log(
  `the largest island (${v05.islandRooms} areas and rooms) built in ${v05.islandMs.toFixed(2)} ms` +
    ` (budget ${V05_BUDGET.islandMs} ms)`,
);
console.log(
  `setting off on a voyage: ${v05.voyageMs.toFixed(2)} ms (budget ${V05_BUDGET.voyageMs} ms)`,
);
scene5(`the Eddy, 4 players at depth 3 (${v05.did.creatures} creatures at once)`, v05.eddy);

const v06 = runV06Checks(() => performance.now());
const scene6 = (name: string, times: { meanMs: number; worstMs: number }) =>
  console.log(
    `${name}: tick mean ${times.meanMs.toFixed(3)} ms, worst ${times.worstMs.toFixed(3)} ms` +
      ` (budget ${V06_BUDGET.meanTickMs} ms and ${V06_BUDGET.worstTickMs} ms)`,
  );
console.log(
  `a Spark network of 300 pieces solved in ${v06.sparkMs.toFixed(2)} ms (budget ${V06_BUDGET.sparkMs} ms)`,
);
console.log(
  `a signal pass of 200 pieces in ${v06.signalMs.toFixed(2)} ms (budget ${V06_BUDGET.signalMs} ms)`,
);
scene6(`40 extractors on one duct network (${v06.did.ducted} ducted)`, v06.ducts);
scene6(
  `4 scheduled trains of 4 carts (${v06.did.tiles} tiles, ${v06.did.riders} villagers riding)`,
  v06.trains,
);
console.log(
  `the Silent Foundry (${v06.foundryRooms} areas and rooms) built in ${v06.foundryMs.toFixed(2)} ms` +
    ` (budget ${V06_BUDGET.foundryMs} ms)`,
);

const v07 = runV07Checks(() => performance.now());
const scene7 = (name: string, times: { meanMs: number; worstMs: number }) =>
  console.log(
    `${name}: tick mean ${times.meanMs.toFixed(3)} ms, worst ${times.worstMs.toFixed(3)} ms` +
      ` (budget ${V07_BUDGET.meanTickMs} ms and ${V07_BUDGET.worstTickMs} ms)`,
  );
console.log(
  `a Nectar network of 100 flowers and 20 spreaders solved in ${v07.nectarMs.toFixed(2)} ms` +
    ` (budget ${V07_BUDGET.nectarMs} ms)`,
);
scene7(`60 functional flowers (${v07.did.harvested} harvested)`, v07.flowers);
console.log(
  `checkPuzzle on a full grid ${v07.puzzleMs.toFixed(3)} ms, lecternOffers ${v07.offersMs.toFixed(3)} ms` +
    ` (budget ${V07_BUDGET.puzzleMs} ms each)`,
);
console.log(
  `the Thaum Core's infusion (${v07.did.wobbles} wobbles): worst tick ${v07.infusionMs.toFixed(3)} ms` +
    ` (budget ${V07_BUDGET.infusionMs} ms)`,
);
console.log(
  `Wisteria Reach (${v07.reachRooms} areas and rooms) built in ${v07.reachMs.toFixed(2)} ms` +
    ` (budget ${V07_BUDGET.reachMs} ms)`,
);

const v08 = runV08Checks(() => performance.now());
const scene8 = (name: string, times: { meanMs: number; worstMs: number }) =>
  console.log(
    `${name}: tick mean ${times.meanMs.toFixed(3)} ms, worst ${times.worstMs.toFixed(3)} ms` +
      ` (budget ${V08_BUDGET.meanTickMs} ms and ${V08_BUDGET.worstTickMs} ms)`,
  );
scene8(
  `${V08_SCENES.APIARIES} apiaries (${v08.did.queens} queens) and ${V08_SCENES.STICKS} crop sticks` +
    ` (mean budget ${V08_BUDGET.hivesMeanMs} ms)`,
  v08.hives,
);
console.log(
  `a banked hour of them: ${v08.hivesBankedMs.toFixed(1)} ms (budget ${V08_BUDGET.bankedHourMs} ms)`,
);
scene8(
  `bugs with ${V08_SCENES.PLAYERS} players (at most ${v08.did.mostBugs} near one, budget ${V08_BUDGET.bugsPerPlayer})`,
  v08.bugs,
);
console.log(
  `districtsOf over ${v08.did.points} points: ${v08.districtsMs.toFixed(3)} ms (budget ${V08_BUDGET.districtsMs} ms)`,
);
scene8(`${V08_SCENES.WORKSHOPS} workshops (${v08.did.made} made)`, v08.workshops);

const v09 = runV09Checks(() => performance.now());
const scene9 = (name: string, times: { meanMs: number; worstMs: number }) =>
  console.log(
    `${name}: tick mean ${times.meanMs.toFixed(3)} ms, worst ${times.worstMs.toFixed(3)} ms` +
      ` (budget ${V09_BUDGET.meanTickMs} ms and ${V09_BUDGET.worstTickMs} ms)`,
  );
scene9(
  `${V09_SCENES.GOLEMS} golems (${v09.did.jobs} steps, mean budget ${V09_BUDGET.golemsMeanMs} ms)`,
  v09.golems,
);
console.log(
  `a banked hour of them: ${v09.golemsBankedMs.toFixed(1)} ms (budget ${V09_BUDGET.bankedHourMs} ms)`,
);
console.log(
  `${V09_SCENES.COLLECTORS} collectors and ${V09_SCENES.LENSES} lenses: ${v09.starlightMs.toFixed(3)} ms` +
    ` over a plain tick (budget ${V09_BUDGET.starlightMs} ms)`,
);
console.log(
  `checkTrace ${v09.traceMs.toFixed(4)} ms, skyTonight ${v09.skyMs.toFixed(4)} ms (budget ${V09_BUDGET.pureMs} ms)`,
);
scene9(`${V09_SCENES.FOCI} players with foci (${v09.did.casts} casts)`, v09.foci);

const problems = [
  ...overBudget(report),
  ...passOverBudget(pass),
  ...v04OverBudget(v04),
  ...v05OverBudget(v05),
  ...v06OverBudget(v06),
  ...v07OverBudget(v07),
  ...v08OverBudget(v08),
  ...v09OverBudget(v09),
];
if (report.sparkBase && (report.sparkBase.made === 0 || report.sparkBase.stops === 0)) {
  problems.push("the Spark base stood still (nothing made or no train stopped)");
}
if (report.magic && (report.magic.harvests === 0 || report.magic.infusions === 0)) {
  problems.push("the flower farm or the ritual circle stood still (no harvest or no infusion)");
}
if (report.life && (report.life.cycles === 0 || report.life.canned === 0)) {
  problems.push("the apiaries or the workshops stood still (no queen's cycle or nothing canned)");
}
if (report.deep && (report.deep.golemJobs === 0 || report.deep.fontTier < 3)) {
  problems.push("the v0.9 corner stood still (no golem step, or the Font is not at tier 3)");
}
for (const problem of problems) console.error(`over budget: ${problem}`);
if (problems.length > 0) process.exit(1);
console.log("load check passed");
