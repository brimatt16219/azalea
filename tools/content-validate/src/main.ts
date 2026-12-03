import { content, validateContent } from "@azalea/content";

// Sprite ids are passed in once the art pipeline generates them (M0 PR 9).
const result = validateContent(content);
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
