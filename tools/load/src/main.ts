import { BUDGET, overBudget, runLoad } from "./run";

/**
 * The load script of the v0.1 spec (14): 8 bots walking, breaking and placing
 * for 10 minutes of game time on one host. Ticks run back to back, so it
 * takes seconds, and each tick is timed on its own.
 *
 * It runs on the full v0.2 island of the v0.2 spec (14) unless asked for the
 * bare starter island, and also times one banked hour of catch-up there.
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
  const { machines, crops, nets, villagers } = report.island;
  console.log(`island: ${machines} machines, ${crops} crops, ${nets} nets, ${villagers} villagers`);
}
console.log(
  `banked hour: ${report.bankedHourMs.toFixed(1)} ms (budget ${BUDGET.perf.bankedHourMs} ms)`,
);

const problems = overBudget(report);
for (const problem of problems) console.error(`over budget: ${problem}`);
if (problems.length > 0) process.exit(1);
console.log("load check passed");
