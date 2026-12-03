# 12. Art Direction and Asset Pipeline

## Decision

All art is **free, code-drawn pixel art**: sprites are stored in the repo as palette-indexed text sources and compiled into atlases by a build script. No paid generators. The `azalea-pixel-art` project skill (`.claude/skills/azalea-pixel-art/SKILL.md`) holds the working rules for drawing and reviewing sprites. This chapter holds the direction and the pipeline.

## Look

- Cozy, soft, readable. Rounded shapes, warm light, gentle saturation. Think a hand-knitted sky world.
- 3/4 top-down view. Light comes from the top left. Shadows fall down and to the right.
- No pure black and no pure white. Outlines use the darkest color of the object's own ramp (selective outlining), slightly darker on the bottom and right.
- Flat-ish shading with 3 to 4 tones per material. Dithering only for large natural surfaces and sparingly.

## Sizes

| Asset | Size |
|---|---|
| Tile top face, tile front face | 16x16 each |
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

## Sprite source format

Each sprite is a `.sprite.json` file in `packages/art/src/<category>/`.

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

- `pnpm art:build` (`tools/atlas`): validates every sprite (size, legend colors exist in the palette, row lengths), expands variants (named `id@variant`, animation frames `id#n`), packs atlases by category (max 2048x2048, with all tile faces on a single page so chunk layers can draw from one texture), writes PNG plus atlas JSON into `apps/client/public/atlas/`, and writes a typed, committed `packages/art/src/spriteIds.ts`.
- `pnpm art:preview <id>`: writes an 8x scaled PNG (optionally tiled 3x3 for tiles, or as an animated strip) to `tmp/preview/` for visual review. `--sheet <category>` renders a contact sheet and `--palette` the swatch sheet. `char --compose body,<hair>,<outfit>` renders every frame of one character look, one row per direction, and `--held <item id>` adds an item in hand.
- `pnpm art:lint`: checks palette compliance, stray single-pixel noise, missing outlines on characters and items, tile edge seams for tileable sprites.
- CI runs `art:build` and `art:lint`.
- Use plain Node with `pngjs` (or equivalent) so the pipeline has no native or paid dependencies.

## Tile rules

- Top faces must tile seamlessly in all directions. Provide 2 to 4 random variants for natural blocks to break repetition. Variants are named `<top>.2`, `<top>.3` and so on, and the block's `topVariants` field says how many there are.
- Front faces show the material's side with a 1 pixel darker lip at the top edge where it meets the top face, and darken slightly toward the bottom.
- Edges between different blocks are handled by the renderer with a 1 pixel shade line, not by transition tiles, to keep the tile count low. Grass gets an optional overhang strip sprite on its front face.
- Liquids animate with 4 frames at 250 ms.

## Character rules (kept simple on purpose)

Code-drawn animation is the weak point of this pipeline, so characters are deliberately economical:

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

### Lighting (D-049)

- Lighting is a client-only layer made with Phaser 4 filters. It never changes what the rules see. The light level that matters in dungeons, the Underside and realms (`04-world.md`) is a separate, simulated number.
- Day and night is a tint over the world, warm at dawn and dusk, cool at night, never so dark that a player cannot see their own island.
- Light sources (lanterns, furnaces, glowing flowers, spells) are content: a tile entity or item declares a light color from the `glow` and `warm` ramps and a radius. At night they lift the tint around them, in stepped rings, not smooth gradients, to stay pixel art.
- Players can turn lighting effects down in settings. The low setting keeps the day and night tint only.

### Larger effects (D-049)

- Effects bigger than a few particles (weather, a Blooming, spell casts, pickups, machine bursts) are sprite sheets in the atlas, played by the client.
- **pixelfx** (MIT) is the candidate source. Its effects are code that draws pixel frames, with a palette option and a sprite sheet export. An effect is baked at build time by a tool in `tools/`, with its palette set to colors from `palette.json`, checked by `art:lint` like any other sprite, and packed into the atlas. The library is a pinned dev dependency and is never shipped to players.
- Baked sheets are listed with their source and license in `assets/CREDITS.md`.
- The trial in v0.2 checks three things before it is adopted: the baked effects sit well next to the hand-drawn art, every pixel can be mapped onto the locked palette, and the atlas stays inside its page budget.

## UI art

- Warm paper and wood panels, pixel 9-slice frames with stepped corners, petal accents. Icons at 16x16 drawn in the same palette.
- The UI is pixel art like the world (D-048): one UI pixel is 3 CSS pixels, every edge, lip and focus mark is a whole number of UI pixels, and corners are notched, never curved. No blur, gradients or soft shadows. Colors come from the palette only.
- All text uses the pixel font Pixelify Sans (open license, shipped with the app), also inside the Phaser canvas.
- Until a 9-slice sprite exists for a surface, its frame is drawn in CSS with the shared `px-frame` styles, which follow the same rules.
- HTML and CSS render panels using the pixel 9-slice images with `image-rendering: pixelated`.

## Naming

`<category>.<name>[.<part>][.<state>]`, matching content ids: `block.grass.top`, `block.grass.front`, `item.wood_axe`, `te.sieve.idle`, `te.sieve.working`, `crop.turnip.stage3`, `char.body.walk_down`, `creature.puffbun.idle`.

## Optional free references

Community tools that take a similar code-drawn approach and may be worth reading for ideas. Review the source and license of each before installing anything:

- `game-assets` skill in the `game-creator` plugin (palette-index arrays rendered at runtime, Phaser oriented).
- `pixel-art-studio` skill (JSON to PNG renderer with a quality check script).
- `pixel-mcp` by adrianoamaral (simple drawing MCP server via npx).

The project skill is the source of truth for Azalea's style regardless of which helpers are used.

## Audio assets (for completeness)

Music and sound are out of scope for code generation. Use permissively licensed packs (CC0 preferred), tracked in `assets/CREDITS.md` with license and source for every file.
