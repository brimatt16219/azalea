import { PASS_BUDGET, passOverBudget, runPassChecks } from "./checks";
import { BUDGET, fastestOf, overBudget, runLoad, type LoadReport } from "./run";
import { V04_BUDGET, runV04Checks, v04OverBudget } from "./v04";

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
  const { machines, crops, nets, villagers, kitchen, sprinklers } = report.island;
  console.log(
    `island: ${machines} machines, ${crops} crops, ${nets} nets, ${villagers} villagers,` +
      ` a kitchen of ${kitchen}, ${sprinklers} sprinklers`,
  );
  const { shipped, cooked, eaten, casts, caught } = report.jobs;
  console.log(
    `jobs: ${shipped} shipped, ${cooked} cooked, ${eaten} eaten, ${casts} casts, ${caught} caught`,
  );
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

const problems = [...overBudget(report), ...passOverBudget(pass), ...v04OverBudget(v04)];
for (const problem of problems) console.error(`over budget: ${problem}`);
if (problems.length > 0) process.exit(1);
console.log("load check passed");
