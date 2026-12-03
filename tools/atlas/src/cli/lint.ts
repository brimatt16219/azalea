import { lintSprite } from "../lint";
import { loadProject, reportProblems } from "../project";

const project = loadProject();
const problems = [
  ...project.errors,
  ...project.sprites.flatMap((sprite) => lintSprite(sprite).map((p) => `${sprite.id}: ${p}`)),
];
if (!reportProblems("art:lint", problems)) {
  const colors = project.palette.size;
  console.log(`art:lint passed (${project.sprites.length} sprite(s), ${colors} palette colors).`);
}
