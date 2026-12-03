---
name: azalea-pixel-art
description: Draw, animate, review and register pixel art for Azalea as palette-indexed .sprite.json sources. Use for any new or changed tile, item icon, tile entity, crop, character layer, creature, particle or UI pixel element.
---

# Azalea Pixel Art

Azalea's art is code-drawn: each sprite is a text grid of palette color keys in `packages/art/src/`, compiled into atlases by `pnpm art:build`. Read `docs/12-art-direction.md` once per session before drawing.

## Hard rules

1. Use only colors from `packages/art/palette.json`. Never invent a hex value. If a sprite truly needs a new color, stop and ask.
2. Sizes: tiles and items 16x16, characters 16x24, large objects in multiples of 16. Every row must have exactly `size[0]` characters and there must be exactly `size[1]` rows.
3. Light from the top left. Highlights on top and left edges, shadows on bottom and right.
4. No pure black or white. Outline with the darkest tone of the object's own ramp. Items, characters and creatures get a full 1 pixel outline. Tiles get none.
5. 3 to 4 tones per material. No gradients built from many near-identical colors. No random single-pixel noise.
6. Tile top faces must tile seamlessly. Check with the 3x3 preview.
7. Transparent pixels are `.` and nothing else.

## Workflow for every sprite

1. **Find neighbors.** Open 2 or 3 existing sprites of the same category and match their tone count, outline weight and level of detail.
2. **Plan in words first.** Write 2 or 3 lines: silhouette, which ramps, where the highlight and shadow go, what makes it readable at 16 pixels. For 16x16, one clear idea per sprite.
3. **Draw the silhouette** as a grid using a single fill key. Check that the shape reads on its own.
4. **Add shading**: base tone, then shadow on the bottom right, then a few highlight pixels on the top left. Then the outline.
5. **Write the file** `packages/art/src/<category>/<id>.sprite.json` in the format from the art direction doc.
6. **Preview and look.** Run `pnpm art:preview <id>` (add `--tile` for tiles, `--strip` for animations) and open the PNG with the Read tool. Judge it as an image, not as text:
   - Is the subject recognizable at a glance at 1x?
   - Is the silhouette clean, with no stray pixels?
   - Does it sit well next to its neighbors (preview with `--with <otherId>`)?
   - For tiles, are seams invisible in the 3x3 view?
7. **Iterate** at least once. First drafts are usually too noisy or too flat. Simplify.
8. **Lint and build**: `pnpm art:lint` then `pnpm art:build`.
9. **Register**: reference the sprite id from the content definition and run `pnpm content:validate`.

## Technique notes

- **Readability beats detail.** At 16x16 a tool is a silhouette plus two tones plus one highlight.
- **Clusters, not pixels.** Shade with connected groups of 3 or more pixels. Avoid checkerboards except deliberate dither on large natural surfaces.
- **Curves** follow consistent step lengths (for example 3,2,1,1,2,3), never jagged.
- **Hue shift** is already in the ramps. Step along the ramp, do not mix ramps for shading.
- **Materials:** wood shows 1 or 2 grain lines. Stone shows 2 or 3 crack or facet clusters. Metal has a hard highlight band. Leaves are rounded clumps with a few light clusters at the top left.
- **Icons of placeable things** show the object in a 3/4 mini view so it matches how it looks placed.

## Animation

- Keep frame counts to the budget in the art direction doc.
- Walk cycle (4 frames): contact, passing, contact (other leg), passing. Body bobs 1 pixel on the passing frames. Arms swing opposite to legs.
- Keep the feet anchor fixed across frames so the sprite does not slide.
- Machines: 2 to 4 frames of the moving part only. Keep the body identical between frames.
- Prefer engine motion (tweens, particles, sway) to extra frames.

## Characters

- Draw onto the shared body template layers. Never redraw the body for an outfit.
- A new hair, hat or outfit must provide every direction the template lists. Use the template's guide file for exact pixel bounds.
- Test with `pnpm art:preview char --compose body,<hair>,<outfit>` (add `--held <item id>` to see an item in hand). It shows every frame, one row per direction.

## Variants

- Seasonal, mutation and dye looks are ramp swaps in the `variants` field. Do not hand-draw recolors.

## Batch work

When asked for a set (for example "all Sprout blocks"), first list every sprite id with a one-line plan and get a go-ahead, then draw them, then produce one contact sheet with `pnpm art:preview --sheet <category>` and review it as a whole for consistency.

## Definition of done

- Lint and build pass.
- Previewed and visually reviewed at least twice.
- Matches neighbors in tone count and outline.
- Referenced by content and visible in the game or the sprite gallery page (`/dev/sprites` in the client).
