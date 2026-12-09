# 12. Art Direction and Asset Pipeline

## Decision

All art is **free pixel art in one locked palette**, and every asset is made with the tool for its kind (D-050). This is mandatory: no sprite is typed by hand as a text grid any more.

| Asset | Tool | Notes |
|---|---|---|
| Tiles, items, icons, UI pieces, tile entities, crops, the player character | **Dotquill** (MIT, a local MCP server) | Drawn on a live canvas the owner can watch and touch up. Its files are the sources |
| Set-piece effects (a Blooming, a boss entrance) | **pixelfx** (MIT) | Baked to sprites with `pnpm fx:bake`, on the locked palette (D-049, D-064). Small and screen-wide effects (rain, glints, dust) are engine particles with Dotquill sprites |
| Detailed creatures, bosses, portraits | **Local diffusion in ComfyUI** | Set up when the first one is due. The output is cleaned up and mapped onto the palette in Dotquill, and the model and its license are recorded in `assets/CREDITS.md` |

No paid generators. Sources live in the repo as palette-indexed files and are compiled into atlases by a build script. The `azalea-pixel-art` project skill (`.claude/skills/azalea-pixel-art/SKILL.md`) holds the working rules for drawing and reviewing sprites, including technique taken from the Codixel skill (MIT). This chapter holds the direction and the pipeline.

## Look

- Cozy, soft, readable. Rounded shapes, warm light, gentle saturation. Think a hand-knitted sky world.
- 3/4 top-down view. Light comes from the top left. Shadows fall down and to the right.
- No pure black and no pure white. Outlines use the darkest color of the object's own ramp (selective outlining), slightly darker on the bottom and right.
- Shading in 3 to 4 tones per material (the outline tone is not counted), placed as clusters that follow the form. A rim of the lightest tone on the top left edge of an object, just inside the outline. Dithering only in thin strips on large natural surfaces, and sparingly.
- Surfaces have texture you can name: grass has tufts of mixed sizes, dirt has pebbles and clods, wood has grain. A tile that is one flat color with a few dots is not finished.
- **Style target.** The approved references are in `packages/art/pixel/style` (a tool and the character facing down) and the grass block (`block/grass/top`, `block/grass/front`). New art is held next to them before it is called done.

## Sizes

| Asset | Size |
|---|---|
| Tile top face | 16x16 |
| Tile front face | 16x12 (16x6 for a slab; stairs use their material's front, D-305), since D-066 |
| Items and icons | 16x16 |
| Small tile entities (sieve, barrel, crop) | 16x16 or 16x24 (may overlap the tile behind) |
| Large tile entities and multiblock parts | Multiples of 16 |
| Characters (players, villagers) | 16x24 frame, feet anchored at bottom center |
| Small creatures | 16x16. Large creatures 32x32. Bosses up to 64x64 |
| UI pixel elements | 9-slice panels on an 8px grid |

Display scale is an integer (3x on typical phones, 3x to 5x on desktop). Never scale sprites by non-integer factors. Nearest-neighbor filtering everywhere.

## Palette

- One master palette, `packages/art/palette.json`, of 58 named colors organized as ramps (index 1 is the darkest tone): `grass_1..5`, `leaf_1..4`, `wood_1..5`, `stone_1..5`, `soil_1..4`, `water_1..4`, `sky_1..4`, `metal_1..5`, `warm_1..5` (reds to golds), `petal_1..5` (pinks to purples), `skin_1..6`, `ink_1..3`, `glow_1..3`.
- Ramps are hue-shifted: shadows lean cool (toward blue-purple), highlights lean warm (toward yellow).
- **Locked.** The owner approved the palette on 2026-12-03 (D-040). Adding or changing a color needs a decision log entry. `pnpm art:lint` checks the palette file against its locked hash.
- Flower mutations and dye recolors are done by ramp swap tables at build time, not by new art.

## Sprite sources

**Dotquill files (the way art is made, D-050).** Each sprite is one `<name>.pixel.json` under `packages/art/pixel`, which is Dotquill's workspace. The path is the sprite id, with folders for the dots: `block/grass/top.pixel.json` is `block.grass.top`, and `block/grass/top/2.pixel.json` is `block.grass.top.2`. Dotquill does not allow dots in a name.

- Every file carries the 58 colors of `palette.json` as its palette (make a new asset with the palette of an existing one). `art:build` maps each pixel back to a palette color name and fails on any color that is not in the locked palette.
- Visible layers are flattened bottom to top. A hidden layer is a sketch and is left out.
- Frames are the animation frames. The first frame's duration is the sprite's `frameMs`.
- What a drawing cannot say goes in `packages/art/pixel/sprites.meta.json`, by sprite id: `anchor` (the default is bottom center, or the middle for `item` and `ui`) and `variants` (ramp swaps).
- `style/` holds approved references, not sprites. `exports/` and `.dotquill/` are Dotquill's own and are not committed.

**Text grids (older art, until it is redrawn).** A `.sprite.json` file in `packages/art/src/<category>/`. Both kinds become the same thing inside the atlas tool, and an id may exist in only one of them. No new `.sprite.json` art is added.

```json
{
  "id": "block.grass.top",
  "size": [16, 16],
  "anchor": [8, 16],
  "legend": { ".": null, "a": "grass_2", "b": "grass_3", "c": "grass_4", "d": "leaf_1" },
  "frames": [
    [
      "bbbcbbbbbbbbcbbb",
      "bcbbbbabbbbbbbbb",
      "... 16 rows of 16 characters ..."
    ]
  ],
  "frameMs": 0,
  "variants": { "autumn": { "grass_2": "warm_2", "grass_3": "warm_3", "grass_4": "warm_4" } }
}
```

- One character per pixel. The legend maps characters to palette color names. `.` is transparent.
- `frames` holds animation frames. `variants` are ramp swaps compiled into extra atlas entries.
- Characters use a shared body template with separate layers (body, hair, top, bottom, hat, held item) composed at build time, so customization and villagers reuse the same frames.

## Pipeline

- `pnpm art:build` (`tools/atlas`): reads both kinds of source, validates every sprite (size, legend colors exist in the palette, row lengths), expands variants (named `id@variant`, animation frames `id#n`), packs every sprite onto one atlas page for v0.1 (max 2048x2048, so terrain, tile entities, characters and drops draw from one texture in one batch, to be split into pages only when one no longer fits), writes PNG plus atlas JSON into `apps/client/public/atlas/`, and writes a typed, committed `packages/art/src/spriteIds.ts`.
- `pnpm art:preview <id>`: writes an 8x scaled PNG (optionally tiled 3x3 for tiles, or as an animated strip) to `tmp/preview/` for visual review. `--sheet <category>` renders a contact sheet and `--palette` the swatch sheet. `char --compose body,<hair>,<outfit>` renders every frame of one character look, one row per direction, and `--held <item id>` adds an item in hand.
- `pnpm art:lint`: checks palette compliance, stray single-pixel noise (at most 3 lone pixels on a sprite, at most 6 on a character layer, where a boot shine or a cheek is one pixel on purpose, and at most 16 on a tile, for blade tips and crumbs), missing outlines on characters and items, tile edge seams for tileable sprites. Dotquill's own `audit` is run on each asset while drawing, and `art:lint` is the gate in CI.
- CI runs `art:build` and `art:lint`.
- Use plain Node with `pngjs` (or equivalent) so the pipeline has no native or paid dependencies.

## Tile rules

- Top faces must tile seamlessly in all directions. Provide 2 to 4 random variants for natural blocks to break repetition. Variants are named `<top>.2`, `<top>.3` and so on, and the block's `topVariants` field says how many there are.
- Front faces show the material's side with a 1 pixel darker lip at the top edge where it meets the top face, and darken slightly toward the bottom.
- Edges between different blocks are handled by the renderer with a 1 pixel shade line, not by transition tiles, to keep the tile count low. Grass gets an optional overhang strip sprite on its front face.
- **Where ground ends, the renderer draws an edge (D-067, D-068).** Edge sets are made by `art:build`, never drawn per block. Two masks are drawn in Dotquill: `mask.edge.top`, the blob template (7x3 tiles, 112x48) with three frames (straight, then two rough looks), and `mask.edge.front` (48x24, 8x12 halves). A mask color only names a role: `petal_3` cuts the pixel away, `ink_1` is the outline, `glow_2` the lip, `ink_2` the shade, and anything else keeps the block's own pixel. The build lays the mask over each block's own top and front, tiled, and steps each role's pixel along that pixel's own ramp (outline up to three steps darker, lip one lighter, shade one darker), so every edge set is in its block's own colors. Every `block.<name>.top` gets `block.<name>.edge.top` and every `block.<name>.front` gets `block.<name>.edge.front`. The style is set per top sprite with `edges` in `sprites.meta.json`: `rough` (natural ground, cobblestone and leaves: two looks, picked per quarter), `straight` (the default, for anything built), `foam` (water: light, one frame per frame of the water so it moves with it, no front) or `none`. Leaves are rough. A rough bite only thickens the outline, it never cuts a hole. The client cuts a top into quarters and a front into halves and picks each piece from the neighbors. The south side of a top has no edge: the front hangs there. A front over nothing gets a dark rounded underside. The `mask` category is not packed into the atlas, and edge sets are not held to the tile rules of `art:lint`.
- **Leaves have holes (D-068),** as Minecraft's do: the darkest tone between the clumps is left transparent on the top, and on the front above its shaded bottom rows. A face with holes on purpose is marked `holes: true` in `sprites.meta.json`, which lets a tile have transparent pixels. Its edge set keeps the holes but closes the outline over them. Leaves sway one pixel in a gust (engine motion, no extra frames).
- **Water is see-through (D-068),** by the block's `seeThrough` alpha, not by palette colors, and sits 3 pixels lower than a full block.
- Liquids animate with 4 frames at 250 ms.

## Character rules (kept simple on purpose)

Hand-made animation is costly, so characters are deliberately economical:

- 4 directions (down, up, left, right; right is the left frames mirrored).
- Idle: 2 frames. Walk: 4 frames. Tool use: 3 frames with the tool as a separate overlay sprite. Hurt, sleep, sit, cheer: 1 to 2 frames each.
- Big head, small body proportions (head about 10 of the 24 pixels) for readable faces and easy hats.
- **Layers.** A character is body, then outfit, then hair, stacked in the same 16x24 frame. Every layer has the same frame names (`char.body.walk_down`, `char.outfit.walk_down`, `char.hair.tuft.walk_down`), and the client draws them on top of each other. Layers are not baked into one sprite per look, because the looks would multiply with every new hair, outfit and hat.
- **The guide** (`packages/art/src/char/char.guide.json`) lists the animations, the outfit looks and the hair styles. For every frame it gives the head offset and the hand: where the held item's icon goes, which pixel of the icon sits there (`grip`), whether the icon is mirrored (`flip`), how many quarter turns clockwise it gets (`turn`, after the flip), and whether it is drawn under the body (`behind`). `art:build` writes the guide to `packages/art/src/charGuide.ts`.
- **Hair** is drawn once per style and direction (`char.hair.<style>.<direction>`). `art:build` turns each drawing into one sprite per animation, moved with the head.
- **Outfits** are drawn once over the body frames. Other looks of the same cut are ramp swaps (`char.outfit.walk_down@tide`). The first name in the guide's `outfits` list is the drawing itself.
- **A held item is the item's own icon**, placed by the guide. It is held by the handle end during tool use and by the middle, slung on the back, while idle or walking, so it never covers the face.
- `art:lint` checks the outline on the stacked character for every look, animation and frame. An outfit or hair layer alone has no full outline and is not checked for one.
- Creatures: 2 frame idle, 2 to 4 frame move, 1 to 2 frame attack telegraph.

## Animation and effects

- Most life comes from the engine, not frames: squash and stretch tweens, bobbing, particles (leaves, petals, sparkles, dust), wind sway on plants through a Phaser 4 filter or row offset, day and night tint, soft drop shadows.
- Particles are 1 to 4 pixel sprites from the palette.

### Lighting (D-049, D-063)

- Lighting is a client-only layer made with Phaser 4 filters. It never changes what the rules see. The light level that matters in dungeons, the Underside and realms (`04-world.md`) is a separate, simulated number.
- Day and night is a tint over the world, warm at dawn and dusk, cool at night, never so dark that a player cannot see their own island.
- Light sources (lanterns, furnaces, glowing flowers, spells) are content: a tile entity or item declares a light color from the `glow` and `warm` ramps and a radius. At night they lift the tint around them in a soft pool that falls off one world pixel at a time, so it stays on the pixel grid (D-063, which replaces the stepped rings of the first plan).
- Height is shown by light: what lies below the ground underfoot is shaded layer by layer, and a block one layer up throws a shadow on the top beside it (D-063).
- Players can turn lighting effects down in settings. The low setting keeps the day and night tint only.

### Larger effects (D-049)

- Set pieces (a Blooming, a boss entrance, a festival firework) are sprites in the atlas, played once by the client. Small and screen-wide effects (rain, pickup glints, dust, leaves) are engine particles with a few Dotquill sprites (D-064).
- **pixelfx** (MIT) is the source of set pieces. `pnpm fx:bake` renders the effects listed in `tools/fx-bake/src/effects.ts` from a checkout of pixelfx at one pinned commit, with their colors set to names from `palette.json`, puts every pixel on the locked palette and writes sprite sources under `packages/art/pixel/fx`. The baked files are committed. pixelfx itself is never a dependency and is never shipped.
- Baked effects are listed with their source and license in `assets/CREDITS.md`.
- The trial in v0.2 (D-064) kept the Blooming burst and turned down the pickup burst (over four tiles wide) and the rain (a full-screen loop of 240 frames). The details are in the v0.2 spec, 11.3.

## UI art

- Warm paper and wood panels, pixel 9-slice frames with stepped corners, petal accents. Icons at 16x16 drawn in the same palette.
- The UI is pixel art like the world (D-048): one UI pixel is 3 CSS pixels, every edge, lip and focus mark is a whole number of UI pixels, and corners are notched, never curved. No blur, gradients or soft shadows. Colors come from the palette only.
- All text uses the pixel font Pixelify Sans (open license, shipped with the app), also inside the Phaser canvas.
- Until a 9-slice sprite exists for a surface, its frame is drawn in CSS with the shared `px-frame` styles, which follow the same rules.
- HTML and CSS render panels using the pixel 9-slice images with `image-rendering: pixelated`.
- The v0.1 set, all `ui` sprites: `ui.panel` (24x24, 8 pixel 9-slice margins), `ui.slot` and `ui.hotbar_highlight` (20x20, around a 16x16 icon), `ui.cell_ok` and `ui.cell_blocked` (16x28 since D-066: the target mark wraps a whole cell, top and front, as one box, and a second frame marks the top alone), `ui.crack.1` to `ui.crack.4`, `ui.chat_bubble` (16x16, 4 pixel 9-slice margins) and `ui.chat_bubble_tail`, `ui.touch.stick_base`, `ui.touch.stick_knob`, `ui.touch.button` and `ui.touch.button_pressed`, and the touch icons `ui.touch.icon.use`, `place`, `bag`, `chat` and `leap`.
- Button glyphs are 16x16 `ui.glyph` sprites. Keyboard keys are blank caps (`ui.glyph.key`, and `ui.glyph.key_wide` at 32x16) with the letter drawn on top in the pixel font, so remapping needs no new art. The mouse has `mouse_left` and `mouse_right`. The gamepad set follows the Xbox layout: `ui.glyph.pad.a`, `b`, `x`, `y`, `lb`, `rb`, `lt`, `rt`, `stick`, `dpad` and `start`. On touch, a hint shows the same icon as the button to press.

## Naming

`<category>.<name>[.<part>][.<state>]`, matching content ids: `block.grass.top`, `block.grass.front`, `item.wood_axe`, `te.sieve.idle`, `te.sieve.working`, `crop.turnip.stage3`, `char.body.walk_down`, `creature.puffbun.idle`.

## Tools and credit

- **Dotquill** (MIT): the drawing tool. It runs on the owner's machine only and is not a dependency of the build. The build reads its files with a small reader in `tools/atlas`.
- **Codixel** (MIT, github.com/mankidev/codixel): a pixel art skill. Its technique (hue-shifted ramps, a two-tone outline taken from the sprite's own colors, rim light, edge cleanup, a self-review checklist) is written into the project skill in our own words. Its code is not used.
- **pixelfx** (MIT): effects, see above.
- Any new tool is reviewed for source and license, and installed by the owner, before it is used.

The project skill is the source of truth for Azalea's style.

## Audio assets (for completeness)

Music and sound are out of scope for code generation. Use permissively licensed packs (CC0 preferred), tracked in `assets/CREDITS.md` with license and source for every file.
