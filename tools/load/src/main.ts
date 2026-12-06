import { PASS_BUDGET, passOverBudget, runPassChecks } from "./checks";
import { BUDGET, overBudget, runLoad } from "./run";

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
 *   pnpm load                 the full run
 *   pnpm load --seconds 60    a shorter one
 *   pnpm load --starter       on the bare starter island
 */
const arg = (name: string, fallback: number): number => {
  const at = process.argv.indexOf(`--${name}`);
  const value = at >= 0 ? Number(process.argv[at + 1]) : fallback;
  if (!Number.isFinite(value) || value <= 0) throw new Error(`--${name} needs a number above 0`);
  return value;
};

const report = await runLoad({
  bots: arg("bots", 8),
  seconds: arg("seconds", 600),
  seed: arg("seed", 7),
  clock: () => performance.now(),
  island: process.argv.includes("--starter") ? "starter" : "full",
});

const { tickMs } = report;
console.log(`${report.bots} bots, ${report.ticks} ticks (${report.ticks / 20} s of game time)`);
console.log(
  `tick: mean ${tickMs.mean.toFixed(3)} ms, 99th percentile ${tickMs.p99.toFixed(3)} ms, worst ${tickMs.worst.toFixed(3)} ms` +
    ` (budget: mean ${BUDGET.perf.meanTickMs} ms, worst ${BUDGET.perf.worstTickMs} ms)`,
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

const problems = [...overBudget(report), ...passOverBudget(pass)];
for (const problem of problems) console.error(`over budget: ${problem}`);
if (problems.length > 0) process.exit(1);
console.log("load check passed");
