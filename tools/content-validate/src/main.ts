import { SPRITES } from "@azalea/art";
import { content, validateContent } from "@azalea/content";

/**
 * Checks the shipped content. Fails on anything wrong.
 *
 * Sprites that content points at but nobody has drawn yet are listed as art
 * still to do. They only fail the check with `--strict-art`, which the
 * milestone wrap-up turns on once the art checklist is done.
 */
const strictArt = process.argv.includes("--strict-art");

const result = validateContent(content, { spriteIds: new Set(Object.keys(SPRITES)) });
const { counts } = result;

const missingArt = result.issues.filter((issue) => issue.code === "missing_sprite");
const problems = strictArt
  ? result.issues
  : result.issues.filter((issue) => issue.code !== "missing_sprite");

for (const issue of problems) {
  console.error(`  ${issue.code.padEnd(14)} ${issue.path}: ${issue.message}`);
}

if (!strictArt && missingArt.length > 0) {
  const names = [...new Set(missingArt.map((issue) => /"([^"]+)"/.exec(issue.message)?.[1]))];
  console.log(`Art still to draw (${names.length}): ${names.join(", ")}`);
}

const summary =
  `${counts.blocks} blocks, ${counts.items} items, ${counts.recipes} recipes, ` +
  `${counts.tileEntities} tile entities, ${counts.species} species, ` +
  `${counts.structures} structures, ${counts.zoneTemplates} zone templates, ` +
  `${counts.skills} skills, ${counts.quests} quests, ${counts.fluids} fluids, ` +
  `${counts.modifiers} modifiers, ${counts.weathers} weathers, ${counts.seasons} seasons, ` +
  `${counts.plotFeatures} plot features, ${counts.podOutcomes} pod outcomes, ` +
  `${counts.villagers} villagers, ${counts.blooms} blooms, ${counts.fish} fish, ` +
  `${counts.weapons} weapons, ${counts.statuses} statuses, ${counts.creatures} creatures, ` +
  `${counts.rooms} rooms, ${counts.dungeons} dungeons, ${counts.murals} murals, ` +
  `${counts.milestones} milestones, ${counts.licenses} licenses, ` +
  `${counts.projects} projects, ${counts.services} services, ` +
  `${counts.animals} animals, ${counts.pets} pets, ` +
  `${counts.festivals} festivals, ${counts.caravans} caravans, ` +
  `${counts.regions} sky regions, ${counts.driftKinds} drift kinds, ${counts.islands} islands, ` +
  `${counts.strings} strings`;

if (problems.length === 0) {
  console.log(`content:validate passed (${summary}).`);
} else {
  console.error(`content:validate failed with ${problems.length} issue(s) (${summary}).`);
  process.exitCode = 1;
}
