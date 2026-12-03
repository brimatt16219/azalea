// Placeholder for commands whose real tool lands later in M0
// (content:validate in PR 3, art:* in PR 9). Exits 0 so CI wiring can be built first.
const name = process.argv[2] ?? "command";
console.log(`${name}: not implemented yet (see docs/21-milestone-m0-plan.md). Nothing to check.`);
