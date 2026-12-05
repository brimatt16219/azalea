---
name: azalea-pixel-art
description: Draw, animate, review and register pixel art for Azalea with the mandatory tool for each kind of asset (Dotquill for tiles, items, icons, UI, tile entities, crops and the player character; pixelfx for effects; local diffusion for detailed creatures, bosses and portraits). Use for any new or changed sprite of any kind.
---

# Azalea Pixel Art

Read `docs/12-art-direction.md` once per session before drawing. Decision D-050 makes the tools below mandatory.

## Which tool

| Asset | Tool |
|---|---|
| Tiles, items, icons, UI pieces, tile entities, crops, the player character, small simple creatures | **Dotquill** (MCP tools `mcp__dotquill__*`) |
| Set-piece effects (a Blooming, a boss entrance) | **pixelfx**, baked with `pnpm fx:bake` (D-049, D-064). Rain, glints and other small effects are engine particles with Dotquill sprites |
| Detailed creatures, bosses, portraits | **Local diffusion in ComfyUI**, then cleaned up and mapped onto the palette in Dotquill |

Never type a sprite as a `.sprite.json` text grid. The old files of that kind are only waiting to be redrawn.

If a tool is missing (Dotquill tools not loaded, ComfyUI not set up), stop and tell the owner. Do not fall back to another way of making the art, and do not install or download a tool yourself: the owner installs tools.

## Hard rules

1. Use only the 58 colors of `packages/art/palette.json` (locked, D-040). Never invent a hex value. Make every new Dotquill asset with `palette: { fromAsset: "block/grass/top" }` so it carries exactly that palette. If a sprite truly needs a new color, stop and ask.
2. Sizes: tiles and items 16x16, characters 16x24, large objects in multiples of 16.
3. Light from the top left. Highlights on top and left edges, shadows on bottom and right.
4. No pure black or white. Items, characters and creatures get a full 1 pixel outline in the darkest tone of the object's own ramp. Tiles get none.
5. 3 to 4 tones per material, not counting the outline tone. No gradients built from many near-identical colors.
6. Tile top faces must tile seamlessly. Check with the 3x3 preview.
7. Hold new art next to the style target before calling it done: `packages/art/pixel/style/` (the axe, the character facing down) and the grass block (`block/grass/top`, `block/grass/front`). The owner approved those, and touched up the character by hand. Match their level of detail, not more and not less.

## Where files go

Dotquill's workspace is `packages/art/pixel`. The asset name is the sprite id with "/" for each dot, because Dotquill does not allow dots: `block.grass.top.2` is the asset `block/grass/top/2`, `item.wood_axe` is `item/wood_axe`. Use lowercase letters, digits and `_`.

- Anchor and ramp-swap variants go in `packages/art/pixel/sprites.meta.json`, keyed by sprite id. The default anchor is bottom center (the middle for `item` and `ui`).
- A hidden layer is left out of the game. Use one for a sketch or a guide.
- Animation frames are Dotquill frames. Give every frame the same duration.
- `style/` is for approved references only.

## Palette legend in Dotquill

One character per pixel, `.` is transparent. Index 1 of a ramp is its darkest tone.

| Ramp | Characters (dark to light) |
|---|---|
| grass 1 to 5 | `0 1 2 3 4` |
| leaf 1 to 4 | `5 6 7 8` |
| wood 1 to 5 | `9 a b c d` |
| stone 1 to 5 | `e f g h i` |
| soil 1 to 4 | `j k l m` |
| water 1 to 4 | `n o p q` |
| sky 1 to 4 | `r s t u` |
| metal 1 to 5 | `v w x y z` |
| warm 1 to 5 | `A B C D E` |
| petal 1 to 5 | `F G H I J` |
| skin 1 to 6 | `K L M N O P` |
| ink 1 to 3 | `Q R S` |
| glow 1 to 3 | `T U V` |

Confirm with the legend `create_asset` returns before relying on this table.

## Workflow for every sprite

1. **Read the tool's guide** once per session: `mcp__dotquill__guide` topic `workflow`, plus the topic for what you are drawing (`tiles`, `sprites`, `outlines`, `animation`, `ui`).
2. **Look at neighbors.** Render 2 or 3 finished assets of the same kind and the style target with `render_preview`. Note their tone count, outline and amount of detail.
3. **Plan in words.** 2 or 3 lines: silhouette, which ramps, where the light and shadow go, and the one idea that makes it readable at 16 pixels.
4. **Silhouette first.** `create_asset`, then block in the shape in a single mid tone and preview it. If the shape does not read as a flat blob, shading will not save it.
5. **Shade in passes**: base tone, shadow clusters on the bottom right, light clusters on the top left, then the outline, then the rim light. Preview after each pass.
6. **Look at the picture.** `render_preview` shows the 1x and 2x copies: judge those, not the zoomed grid. Tiles with `tile: true`. Animations with `diff: true`.
7. **Run the self-review** below and fix what it finds. First drafts are usually too noisy or too flat.
8. **Audit**: `mcp__dotquill__audit` on the asset.
9. **Build and lint**: `pnpm art:build` then `pnpm art:lint`. Then `pnpm art:preview --sheet <category>` to see it among the whole set.
10. **Register**: reference the sprite id from the content definition and run `pnpm content:validate`.

The owner can watch and touch up any asset in the Dotquill viewer. If a file changed since you last wrote it, read it again with `get_asset` and keep the owner's pixels.

## Technique

Much of this section is adapted, in our own words, from the Codixel skill (MIT, github.com/mankidev/codixel). Its code is not used.

- **Readability beats detail.** At 16x16 a tool is a silhouette, two or three tones and one highlight.
- **Clusters, not pixels.** Shade with connected groups. A lone pixel must be something: a blade tip, a pebble, an eye glint. If you cannot name it, remove it.
- **Hue-shifted ramps.** Shadows lean cool, lights lean warm. That shift is already built into the ramps, so step along one ramp. Borrow from a neighboring ramp only for a deliberate accent (a `glow` buckle, a `petal` blossom).
- **Two-tone outline from the sprite's own colors.** The outline is the darkest tone of the material it wraps, never one global dark. Where two materials meet inside a sprite, the darker one draws the line. On the top left, where light hits, the outline may step up one tone on large sprites (32 pixels and up). At 16 pixels keep it at the darkest tone so `art:lint` passes and the shape stays crisp.
- **Rim light.** One row or column of the lightest tone just inside the outline on the top and left. Break it once or twice so it does not look like a frame.
- **Edge cleanup.** Walk the outline: no doubled corners (an L of three outline pixels where a diagonal step of two would do), no jaggies (curves step in runs like 3, 2, 1, 1, 2, 3, never 3, 1, 3), no single-pixel bumps or holes.
- **Banding.** Do not let a shade line hug the outline at a constant distance all the way round. Let shadow pool where the form turns away from the light.
- **Dither only in thin strips,** one or two rows where two tones meet on a large natural surface. Never as a fill.
- **Texture you can name.** Grass has tufts of mixed sizes (a light tip over a dark root, some two wide, some single), not an even pattern. Dirt has pebbles and clods with a light top and dark underside. Wood has 1 or 2 grain lines and plank seams. Stone has 2 or 3 facet clusters. Metal has a hard highlight band. Leaves are rounded clumps, lighter at the top left.
- **Tiles: check for the grid.** In the 3x3 preview squint for rows, columns or diagonals of repeated marks. Move or remove the offender. Keep strong features away from the tile edge unless they wrap.
- **Front faces** carry the top material's lip in their first rows (grass hangs over dirt in an uneven fringe) and darken slightly toward the bottom.
- **Icons of placeable things** show the object in a 3/4 mini view so it matches how it looks placed.

## Self-review (do this on the 1x and 2x copies)

1. Can I name the subject in one second at 1x?
2. Is the silhouette clean, with nothing I cannot name?
3. Is the light from the top left everywhere, the rim included?
4. Does every material use at most 4 tones, from one ramp?
5. Is the outline unbroken and in the right tone? Any doubled corners or jaggies?
6. Any banding, pillow shading (light in the middle, dark all around) or flat areas with no form?
7. Next to the style target and its neighbors, is it the same amount of detail and contrast?
8. Tiles: no seams, no visible grid of repeats.
9. Animations: feet fixed, nothing jittering that should hold still (`diff: true`).

## Animation

- Keep frame counts to the budget in the art direction doc.
- Walk cycle (4 frames): contact, passing, contact (other leg), passing. Body bobs 1 pixel on the passing frames. Arms swing opposite to legs.
- Keep the feet anchor fixed across frames so the sprite does not slide.
- Machines: 2 to 4 frames of the moving part only. Keep the body identical between frames.
- Prefer engine motion (tweens, particles, sway) to extra frames.

## Characters

- A character is three stacked layers with the same frame names: body, outfit, hair. Never redraw the body for an outfit.
- The guide (`packages/art/src/char/char.guide.json`) places the hair and the held item on every frame. Hair is drawn once per style and direction. Outfit colorings are ramp-swap variants.
- The approved look is `style/hero_down`: symmetric hair and outline, no shading column down the right side of the hair.
- Test with `pnpm art:preview char --compose body,<hair>,<outfit> [--held <item id>]`.

## Variants

- Seasonal, mutation and dye looks are ramp swaps in the `variants` field of `sprites.meta.json`. Do not hand-draw recolors.
- Mutation looks come from the `mutation` look set in `packages/art/pixel/looks.json` (D-083). A new item that carries quality gets `"looks": ["mutation"]` in `sprites.meta.json` and nothing else; `content:validate --strict-art` fails until it has them.

## Diffusion art (when the first creature, boss or portrait is due)

- The owner sets up ComfyUI and the model. Record the model, any LoRA and their licenses in `assets/CREDITS.md` before any output is committed.
- Generated images are raw material. Bring them into Dotquill (`import_png`), reduce to the locked palette, redraw the outline and clean the edges by hand, and run the same self-review. Nothing goes in the game that has not been through Dotquill and `art:lint`.

## Batch work

When asked for a set, first list every sprite id with a one-line plan and get a go-ahead, then draw them, then produce one contact sheet with `pnpm art:preview --sheet <category>` and review it as a whole for consistency.

## Definition of done

- Drawn with the right tool, in the locked palette.
- Self-review done, previewed and looked at at least twice, audit run.
- `art:build` and `art:lint` pass.
- Sits well next to the style target and its neighbors.
- Referenced by content and visible in the game or the sprite gallery page (`/dev/sprites` in the client).
