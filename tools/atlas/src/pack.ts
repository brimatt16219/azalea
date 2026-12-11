export interface PackInput {
  name: string;
  width: number;
  height: number;
  /** The sprite a frame belongs to: a sprite's frames are kept on one page (packPages). */
  sprite?: string;
}
export interface Placement extends PackInput {
  x: number;
  y: number;
}
export interface PackResult {
  width: number;
  height: number;
  placements: Placement[];
}

const nextPowerOfTwo = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(1, n)));

/**
 * Shelf packer. Sorts by height, fills rows left to right, and grows the page
 * in powers of two until everything fits. Order is deterministic so the atlas
 * does not churn between builds. Throws if the sprites cannot fit in one page.
 */
export function pack(inputs: readonly PackInput[], maxSize = 2048, padding = 1): PackResult {
  const sorted = [...inputs].sort(
    (a, b) => b.height - a.height || b.width - a.width || a.name.localeCompare(b.name),
  );
  const widest = Math.max(0, ...sorted.map((s) => s.width + padding * 2));

  for (let size = nextPowerOfTwo(widest); size <= maxSize; size *= 2) {
    const placements: Placement[] = [];
    let x = 0;
    let y = 0;
    let shelf = 0;
    let fits = true;
    for (const input of sorted) {
      const w = input.width + padding * 2;
      const h = input.height + padding * 2;
      if (x + w > size) {
        x = 0;
        y += shelf;
        shelf = 0;
      }
      if (y + h > size) {
        fits = false;
        break;
      }
      placements.push({ ...input, x: x + padding, y: y + padding });
      x += w;
      shelf = Math.max(shelf, h);
    }
    if (fits) {
      return { width: size, height: nextPowerOfTwo(y + shelf), placements };
    }
  }
  throw new Error(`sprites do not fit in one ${maxSize}x${maxSize} atlas page`);
}

/** One page of a multi-page pack. */
export interface PackedPage extends PackResult {
  /** The page's name: the group's own name for the first, then `<group>-2`, `<group>-3`. */
  name: string;
}

/**
 * Packs sprites onto as many pages of `maxSize` as they need (D-318). Each
 * page is filled shelf by shelf in the same order `pack` uses, and what does
 * not fit goes on to the next page, so a page's contents only change when a
 * sprite before it does.
 */
export function packPages(
  group: string,
  inputs: readonly PackInput[],
  maxSize = 2048,
  padding = 1,
): PackedPage[] {
  const sorted = [...inputs].sort(
    (a, b) => b.height - a.height || b.width - a.width || a.name.localeCompare(b.name),
  );
  for (const input of sorted) {
    if (input.width + padding * 2 > maxSize || input.height + padding * 2 > maxSize) {
      throw new Error(`${input.name} is larger than one ${maxSize}x${maxSize} atlas page`);
    }
  }
  const order = new Map(sorted.map((input, i) => [input.name, i]));
  const pages: PackedPage[] = [];
  let rest = sorted;
  while (rest.length > 0 || pages.length === 0) {
    const placements: Placement[] = [];
    const left: PackInput[] = [];
    let x = 0;
    let y = 0;
    let shelf = 0;
    let full = false;
    for (const input of rest) {
      const w = input.width + padding * 2;
      const h = input.height + padding * 2;
      if (full) {
        left.push(input);
        continue;
      }
      if (x + w > maxSize) {
        x = 0;
        y += shelf;
        shelf = 0;
      }
      if (y + h > maxSize) {
        full = true;
        left.push(input);
        continue;
      }
      placements.push({ ...input, x: x + padding, y: y + padding });
      x += w;
      shelf = Math.max(shelf, h);
    }
    // The frames of one sprite stay on one page: any of a sprite that did not all fit go on
    // with it to the next (the client reads a sprite's frames from one page).
    const split = new Set(left.flatMap((input) => (input.sprite ? [input.sprite] : [])));
    if (split.size > 0) {
      for (let i = placements.length - 1; i >= 0; i--) {
        const placed = placements[i];
        if (placed?.sprite && split.has(placed.sprite)) {
          placements.splice(i, 1);
          const { x, y, ...input } = placed;
          void x;
          void y;
          left.push(input);
        }
      }
      left.sort((a, b) => (order.get(a.name) ?? 0) - (order.get(b.name) ?? 0));
    }
    // A page that fits in a smaller square is packed again at that size, as `pack` would.
    const name = pages.length === 0 ? group : `${group}-${pages.length + 1}`;
    if (left.length === 0) {
      pages.push({ name, ...pack(rest, maxSize, padding) });
    } else {
      pages.push({ name, width: maxSize, height: maxSize, placements });
    }
    rest = left;
  }
  return pages;
}
