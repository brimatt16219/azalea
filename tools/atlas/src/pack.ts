export interface PackInput {
  name: string;
  width: number;
  height: number;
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
