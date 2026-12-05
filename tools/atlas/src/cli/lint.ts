import { lintCharacters } from "../character";
import { lintSprite } from "../lint";
import { loadProject, reportProblems } from "../project";

const project = loadProject();
const problems = [
  ...project.errors,
  ...project.sprites.flatMap((sprite) =>
    lintSprite(sprite, { holes: project.holes.has(sprite.id.split("@")[0] ?? "") }).map(
      (p) => `${sprite.id}: ${p}`,
    ),
  ),
  ...(project.guide ? lintCharacters(project.sprites, project.guide) : []),
];
if (!reportProblems("art:lint", problems)) {
  const colors = project.palette.size;
  console.log(`art:lint passed (${project.sprites.length} sprite(s), ${colors} palette colors).`);
}
