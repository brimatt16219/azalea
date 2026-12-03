import { SPRITES } from "@azalea/art";
import { content, validateContent } from "@azalea/content";

const result = validateContent(content, { spriteIds: new Set(Object.keys(SPRITES)) });
const { counts } = result;

for (const issue of result.issues) {
  console.error(`  ${issue.code.padEnd(14)} ${issue.path}: ${issue.message}`);
}

const summary =
  `${counts.blocks} blocks, ${counts.items} items, ${counts.recipes} recipes, ` +
  `${counts.tileEntities} tile entities, ${counts.strings} strings`;

if (result.ok) {
  console.log(`content:validate passed (${summary}).`);
} else {
  console.error(`content:validate failed with ${result.issues.length} issue(s) (${summary}).`);
  process.exitCode = 1;
}
