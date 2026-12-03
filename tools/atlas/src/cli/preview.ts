import { join } from "node:path";
import { parseArgs } from "node:util";
import { composeCharacter, directionOf, flipAndTurn, heldOrigin } from "../character";
import { blit, createImage, fillRect, scale, writePng } from "../image";
import { parseHex, type Rgb } from "../palette";
import { loadProject, previewDir, reportProblems, type Project } from "../project";
import { categoryOf, renderFrame, renderGrid, type Image, type ResolvedSprite } from "../sprite";

const SCALE = 8;
/** Neutral backdrop so both dark outlines and light highlights can be judged. */
const BACKDROP: Rgb = [116, 132, 150];

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    tile: { type: "boolean", default: false },
    strip: { type: "boolean", default: false },
    with: { type: "string", multiple: true, default: [] },
    sheet: { type: "string" },
    palette: { type: "boolean", default: false },
    out: { type: "string" },
    compose: { type: "string" },
    held: { type: "string" },
  },
});

const project = loadProject();
if (!reportProblems("art:preview", project.errors)) main(project);

function main(project: Project) {
  const find = (id: string): ResolvedSprite => {
    const sprite = project.sprites.find((s) => s.id === id);
    if (!sprite) {
      const known = project.sprites.map((s) => s.id).join(", ");
      throw new Error(`No sprite with id "${id}". Known sprites: ${known || "(none)"}`);
    }
    return sprite;
  };
  const save = (name: string, image: Image) => {
    const path = values.out ?? join(previewDir, `${name}.png`);
    writePng(path, image);
    console.log(path);
  };

  if (values.palette) return save("palette", paletteSheet(project));

  if (values.sheet) {
    const sprites = project.sprites.filter((s) => categoryOf(s.id) === values.sheet);
    if (sprites.length === 0) throw new Error(`No sprites in category "${values.sheet}".`);
    return save(
      `sheet.${values.sheet}`,
      row(sprites.map((s) => renderFrame(s, 0, project.palette))),
    );
  }

  if (values.compose) return save(composeName(), composeSheet(project, find));

  const id = positionals[0];
  if (!id) {
    throw new Error(
      "Usage: pnpm art:preview <id> [--tile] [--strip] [--with <id>] | --sheet <category> | --palette" +
        " | char --compose body,<hair>,<outfit> [--held <item id>]",
    );
  }
  const sprite = find(id);

  if (values.strip) {
    return save(
      `${id}.strip`,
      row(sprite.frames.map((_, f) => renderFrame(sprite, f, project.palette))),
    );
  }
  if (values.tile) {
    const tile = renderFrame(sprite, 0, project.palette);
    const grid = createImage(tile.width * 3, tile.height * 3, BACKDROP);
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) blit(grid, tile, x * tile.width, y * tile.height);
    }
    return save(`${id}.tile`, scale(grid, SCALE));
  }
  const all = [sprite, ...values.with.map(find)];
  save(id, row(all.map((s) => renderFrame(s, 0, project.palette))));
}

function composeName() {
  return `char.${(values.compose ?? "").replaceAll(",", ".")}${values.held ? `.${values.held}` : ""}`;
}

/** One row per direction, every animation frame in order, with room around for a held item. */
function composeSheet(project: Project, find: (id: string) => ResolvedSprite): Image {
  const guide = project.guide;
  if (!guide)
    throw new Error("There is no character guide (packages/art/src/char/char.guide.json).");
  const [, hair, outfit] = (values.compose ?? "").split(",");
  if (!hair || !outfit) throw new Error("Use --compose body,<hair>,<outfit>.");
  const held = values.held ? find(values.held) : undefined;
  const pad = held ? 12 : 2;
  const [width, height] = [16, 24];
  const directions = [...new Set(Object.keys(guide.anims).map(directionOf))];
  const perRow = directions.map((direction) =>
    Object.keys(guide.anims)
      .filter((anim) => directionOf(anim) === direction)
      .flatMap((anim) => {
        const result = composeCharacter(project.sprites, guide, { hair, outfit }, anim);
        if ("error" in result) throw new Error(result.error);
        return result.frames.map((grid, f) => ({ grid, frame: guide.anims[anim]?.frames[f] }));
      }),
  );
  const cellW = width + pad * 2;
  const cellH = height + pad * 2;
  const sheet = createImage(
    Math.max(...perRow.map((cells) => cells.length)) * cellW,
    perRow.length * cellH,
    BACKDROP,
  );
  perRow.forEach((cells, rowIndex) =>
    cells.forEach(({ grid, frame }, i) => {
      const x = i * cellW + pad;
      const y = rowIndex * cellH + pad;
      const body = renderGrid(grid, project.palette);
      const drawHeld = () => {
        const icon = held?.frames[0];
        if (!icon || !frame) return;
        const [hx, hy] = heldOrigin(frame, icon.length);
        blit(
          sheet,
          renderGrid(flipAndTurn(icon, frame.flip, frame.turn), project.palette),
          x + hx,
          y + hy,
        );
      };
      if (frame?.behind) drawHeld();
      blit(sheet, body, x, y);
      if (!frame?.behind) drawHeld();
    }),
  );
  return scale(sheet, SCALE);
}

/** Sprites side by side at 8x with a small gap, bottoms aligned. */
function row(images: Image[]): Image {
  const gap = 2;
  const height = Math.max(...images.map((i) => i.height)) + gap * 2;
  const width = images.reduce((sum, i) => sum + i.width + gap, gap);
  const sheet = createImage(width, height, BACKDROP);
  let x = gap;
  for (const image of images) {
    blit(sheet, image, x, height - gap - image.height);
    x += image.width + gap;
  }
  return scale(sheet, SCALE);
}

/** One row per ramp, darkest on the left, in the order of palette.json. */
function paletteSheet(project: Project): Image {
  const swatch = 40;
  const gap = 6;
  const ramps = Object.entries(project.paletteFile.ramps);
  const longest = Math.max(...ramps.map(([, colors]) => colors.length));
  const sheet = createImage(
    gap + longest * (swatch + gap),
    gap + ramps.length * (swatch + gap),
    BACKDROP,
  );
  ramps.forEach(([, colors], rowIndex) => {
    colors.forEach((color, i) => {
      fillRect(
        sheet,
        gap + i * (swatch + gap),
        gap + rowIndex * (swatch + gap),
        swatch,
        swatch,
        parseHex(color),
      );
    });
  });
  return sheet;
}
