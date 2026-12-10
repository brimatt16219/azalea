/**
 * Where each quest of an Almanac tab sits on its graph. A tab whose quests all
 * have a `pos` is laid out by hand, with paths that branch, split and merge as
 * their author drew them (D-307). Any other tab is worked out from what the
 * quests need and their chapters (D-304), as below.
 *
 * Each chapter is a band. Inside a band a quest stands one column after the
 * last quest of its chapter it needs, so a chain reads left to right, and the
 * quests of a column are ordered by where the quests they need sit, which
 * keeps lines from crossing. Chapters that need each other both ways share a
 * band. A band that is too wide wraps onto a second row of columns, and the
 * bands are laid left to right like words on a page, wrapping onto the next
 * shelf, at the width that brings the whole tab closest to the shape asked.
 *
 * Everything is in grid steps: a column is one step across, a row one step
 * down. Labels and lanes are fractions of a row.
 */

export interface LayoutQuest {
  id: string;
  chapter: string;
  needs: readonly string[];
  /** Placed by hand, in grid steps. */
  pos?: { x: number; y: number } | undefined;
}

export interface LayoutShape {
  /** Pixels per column and per row, used only to judge the shape. */
  stepX: number;
  stepY: number;
  /** The width over the height the whole tab aims for, in pixels. */
  aspect: number;
  /** Rows above a band for its name. */
  label: number;
  /** Rows above each row of columns, where the lines from far away run. */
  lane: number;
  /** Rows between one shelf of bands and the next. */
  gap: number;
}

export interface QuestSpot {
  col: number;
  row: number;
  /** The band the quest is in, an index into `bands`. */
  band: number;
  /** The row of the lane over the quest's row of columns. */
  lane: number;
}

export interface QuestBand {
  /** Its chapters, in the order they first appear. */
  chapters: string[];
  col: number;
  row: number;
  cols: number;
  rows: number;
}

export interface QuestLayout {
  spots: Map<string, QuestSpot>;
  /** The chapters of a tab laid out by itself; none on a tab laid out by hand. */
  bands: QuestBand[];
  /** Laid out by hand (D-307): lines are plain elbows and no lane is kept. */
  byHand: boolean;
  cols: number;
  rows: number;
}

export const DEFAULT_SHAPE: LayoutShape = {
  stepX: 72,
  stepY: 60,
  aspect: 16 / 9,
  label: 0.5,
  lane: 0.3,
  gap: 0.3,
};

/** One chapter group with its quests in columns, ready to be wrapped. */
interface Band {
  chapters: string[];
  /** The ordered layers, before tall ones are split. */
  layers: string[][];
}

/** The chapters in bands: those that need each other both ways together, in an order where needs come first. */
function chapterBands(quests: readonly LayoutQuest[]): string[][] {
  const chapterOf = new Map(quests.map((quest) => [quest.id, quest.chapter]));
  const chapters = [...new Set(quests.map((quest) => quest.chapter))];
  const index = new Map(chapters.map((chapter, i) => [chapter, i]));
  const reach = chapters.map((_, i) => chapters.map((__, j) => i === j));
  for (const quest of quests) {
    const to = index.get(quest.chapter) ?? 0;
    for (const need of quest.needs) {
      const from = index.get(chapterOf.get(need) ?? "");
      const row = from === undefined ? undefined : reach[from];
      if (row) row[to] = true;
    }
  }
  // Closed under "and then": a few chapters a tab, so the plain way is fine.
  for (let k = 0; k < chapters.length; k++) {
    for (let i = 0; i < chapters.length; i++) {
      for (let j = 0; j < chapters.length; j++) {
        if (reach[i]?.[k] && reach[k]?.[j]) (reach[i] ?? [])[j] = true;
      }
    }
  }
  const groups: number[][] = [];
  const groupOf = new Map<number, number>();
  chapters.forEach((_, i) => {
    const same = groups.findIndex((group) => {
      const first = group[0] ?? 0;
      return reach[i]?.[first] && reach[first]?.[i];
    });
    if (same >= 0) {
      groups[same]?.push(i);
      groupOf.set(i, same);
    } else {
      groupOf.set(i, groups.length);
      groups.push([i]);
    }
  });
  // Needs first, and otherwise in the order the chapters first appear.
  const placed: number[] = [];
  const left = new Set(groups.map((_, g) => g));
  while (left.size > 0) {
    const next = [...left].find((g) =>
      [...left].every(
        (other) =>
          other === g ||
          !(groups[other] ?? []).some((i) => (groups[g] ?? []).some((j) => reach[i]?.[j])),
      ),
    );
    // There is always one, since groups that reach each other were merged.
    const g = next ?? [...left][0] ?? 0;
    placed.push(g);
    left.delete(g);
  }
  return placed.map((g) => (groups[g] ?? []).map((i) => chapters[i] ?? ""));
}

/** The mean of some numbers, or a fallback when there are none. */
const mean = (values: readonly number[], fallback: number) =>
  values.length === 0 ? fallback : values.reduce((sum, value) => sum + value, 0) / values.length;

/** A band's quests in layers by how deep they stand in what they need, ordered to cross few lines. */
function layered(chapters: readonly string[], quests: readonly LayoutQuest[]): string[][] {
  const mine = quests.filter((quest) => chapters.includes(quest.chapter));
  const ids = new Set(mine.map((quest) => quest.id));
  const byId = new Map(mine.map((quest) => [quest.id, quest]));
  const inside = (quest: LayoutQuest) => quest.needs.filter((need) => ids.has(need));
  const depth = new Map<string, number>();
  const depthOf = (id: string, trail: ReadonlySet<string>): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    const quest = byId.get(id);
    // A loop in the needs is the validator's to report; here it ends the walk.
    const needs = quest ? inside(quest).filter((need) => !trail.has(need)) : [];
    const next = new Set(trail).add(id);
    const value = Math.max(0, ...needs.map((need) => depthOf(need, next) + 1));
    depth.set(id, value);
    return value;
  };
  const layers: string[][] = [];
  for (const quest of mine) {
    const d = depthOf(quest.id, new Set());
    (layers[d] ??= []).push(quest.id);
  }
  const filled = layers.filter((layer) => layer !== undefined);

  // Where each quest is in its layer, measured from the layer's middle.
  const place = new Map<string, number>();
  const measure = (layer: readonly string[]) =>
    layer.forEach((id, i) => place.set(id, i - (layer.length - 1) / 2));
  filled.forEach(measure);
  const users = new Map<string, string[]>();
  for (const quest of mine) {
    for (const need of inside(quest)) users.set(need, [...(users.get(need) ?? []), quest.id]);
  }
  const sortBy = (layer: string[], key: (id: string) => readonly string[]) => {
    const keyed = layer.map((id, i) => ({
      id,
      i,
      at: mean(
        key(id).map((other) => place.get(other) ?? 0),
        place.get(id) ?? 0,
      ),
    }));
    keyed.sort((a, b) => a.at - b.at || a.i - b.i);
    layer.splice(0, layer.length, ...keyed.map((entry) => entry.id));
    measure(layer);
  };
  const needsOf = (id: string) => {
    const quest = byId.get(id);
    return quest ? inside(quest) : [];
  };
  // A few sweeps each way are plenty for a chapter of a dozen quests.
  for (let round = 0; round < 4; round++) {
    for (const layer of filled.slice(1)) sortBy(layer, needsOf);
    for (const layer of filled.slice(0, -1).reverse()) sortBy(layer, (id) => users.get(id) ?? []);
  }
  for (const layer of filled.slice(1)) sortBy(layer, needsOf);
  return filled;
}

/** A layer taller than `most` becomes several columns side by side. */
function columnsOf(layers: readonly string[][], most: number): string[][] {
  return layers.flatMap((layer) => {
    const parts = Math.ceil(layer.length / most);
    const size = Math.ceil(layer.length / parts);
    return Array.from({ length: parts }, (_, i) => layer.slice(i * size, (i + 1) * size));
  });
}

/** Columns cut into rows of at most `width`, as evenly as they go. */
function wrapped(columns: readonly string[][], width: number): string[][][] {
  const parts = Math.ceil(columns.length / width);
  const size = Math.ceil(columns.length / parts);
  return Array.from({ length: parts }, (_, i) => columns.slice(i * size, (i + 1) * size));
}

interface Trial {
  layout: QuestLayout;
  /** How many columns were split or rows wrapped: each makes lines longer. */
  folds: number;
}

function trial(bands: readonly Band[], width: number, most: number, shape: LayoutShape): Trial {
  const spots = new Map<string, QuestSpot>();
  const placed: QuestBand[] = [];
  let folds = 0;
  let col = 0;
  let shelfTop = 0;
  let shelfRows = 0;
  let widest = 0;
  bands.forEach((band, b) => {
    const columns = columnsOf(band.layers, most);
    folds += columns.length - band.layers.length;
    const segments = wrapped(columns, width);
    folds += segments.length - 1;
    const cols = Math.max(...segments.map((segment) => segment.length));
    const rows =
      shape.label +
      segments.reduce(
        (sum, segment) => sum + shape.lane + Math.max(...segment.map((column) => column.length)),
        0,
      );
    if (col > 0 && col + cols > width) {
      shelfTop += shelfRows + shape.gap;
      shelfRows = 0;
      col = 0;
    }
    let top = shelfTop + shape.label;
    for (const segment of segments) {
      const lane = top;
      const height = Math.max(...segment.map((column) => column.length));
      segment.forEach((column, c) => {
        const offset = Math.floor((height - column.length) / 2);
        column.forEach((id, r) => {
          spots.set(id, { col: col + c, row: top + shape.lane + offset + r, band: b, lane });
        });
      });
      top += shape.lane + height;
    }
    placed.push({ chapters: band.chapters, col, row: shelfTop, cols, rows });
    col += cols;
    widest = Math.max(widest, col);
    shelfRows = Math.max(shelfRows, rows);
  });
  return {
    layout: { spots, bands: placed, byHand: false, cols: widest, rows: shelfTop + shelfRows },
    folds,
  };
}

/** How far a layout is from the shape asked, with a little against folds and empty room. */
function cost({ layout, folds }: Trial, count: number, shape: LayoutShape): number {
  const width = layout.cols * shape.stepX;
  const height = Math.max(1, layout.rows) * shape.stepY;
  const off = Math.abs(Math.log(width / height / shape.aspect));
  const room = Math.log((layout.cols * layout.rows) / Math.max(1, count));
  return off + 0.04 * folds + 0.6 * room;
}

/** A tab laid out by hand: each quest where its `pos` says, the top left corner at 0, 0. */
function byHand(quests: readonly LayoutQuest[]): QuestLayout {
  const xs = quests.map((quest) => quest.pos?.x ?? 0);
  const ys = quests.map((quest) => quest.pos?.y ?? 0);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spots = new Map<string, QuestSpot>();
  quests.forEach((quest, i) => {
    const row = (ys[i] ?? 0) - minY;
    spots.set(quest.id, { col: (xs[i] ?? 0) - minX, row, band: 0, lane: row });
  });
  return {
    spots,
    bands: [],
    byHand: true,
    cols: Math.max(...xs) - minX + 1,
    rows: Math.max(...ys) - minY + 1,
  };
}

/** Lays out one tab's quests. The same quests in the same order always give the same layout. */
export function layOutQuests(
  quests: readonly LayoutQuest[],
  shape: LayoutShape = DEFAULT_SHAPE,
): QuestLayout {
  if (quests.length === 0) return { spots: new Map(), bands: [], byHand: false, cols: 0, rows: 0 };
  if (quests.every((quest) => quest.pos)) return byHand(quests);
  const bands: Band[] = chapterBands(quests).map((chapters) => ({
    chapters,
    layers: layered(chapters, quests),
  }));
  const tallest = Math.max(...bands.flatMap((band) => band.layers.map((layer) => layer.length)));
  const widest = Math.max(...bands.map((band) => band.layers.length));
  const total = bands.reduce((sum, band) => sum + band.layers.length, 0);
  let best: { trial: Trial; cost: number } | null = null;
  for (let most = Math.min(3, tallest); most <= tallest; most++) {
    for (let width = Math.min(3, widest); width <= total * 2; width++) {
      const next = trial(bands, width, most, shape);
      const value = cost(next, quests.length, shape);
      if (!best || value < best.cost - 1e-9) best = { trial: next, cost: value };
    }
  }
  return best?.trial.layout ?? trial(bands, total, tallest, shape).layout;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * The line from a quest's right side to the left side of one that needs it,
 * in pixels, as the corners of straight pieces. Into the next column it is an
 * elbow in the gap between them. From farther away it climbs to the lane over
 * the later quest's row, runs along it and comes down in the gap before it,
 * so it never runs through a quest's own column.
 */
export function questLine(from: Point, to: Point, lane: number, gapX: number): Point[] {
  const half = gapX / 2;
  if (Math.abs(to.x - from.x - gapX) < 1) {
    const mid = from.x + half;
    return [from, { x: mid, y: from.y }, { x: mid, y: to.y }, to];
  }
  return [
    from,
    { x: from.x + half, y: from.y },
    { x: from.x + half, y: lane },
    { x: to.x - half, y: lane },
    { x: to.x - half, y: to.y },
    to,
  ];
}

/**
 * The line of a tab laid out by hand (D-307): out of the earlier quest's
 * right side to halfway, up or down, and into the later quest's left side.
 * Under a quest straight below the one it needs, it is a drop between them.
 */
export function handLine(from: Point, to: Point): Point[] {
  const mid = Math.round((from.x + to.x) / 2);
  // Straight below: only the drop shows, between the two quests.
  if (to.x <= from.x)
    return [
      { x: mid, y: from.y },
      { x: mid, y: to.y },
    ];
  return [from, { x: mid, y: from.y }, { x: mid, y: to.y }, to];
}

/** The quest to start a tab at: the first one open, else the first waiting to be claimed, in reading order. */
export function firstToWorkOn<T extends string>(
  layout: QuestLayout,
  stateOf: (id: string) => T,
  wanted: readonly T[],
): string | undefined {
  const order = [...layout.spots.entries()].sort(
    ([, a], [, b]) => a.band - b.band || a.col - b.col || a.row - b.row,
  );
  for (const state of wanted) {
    const found = order.find(([id]) => stateOf(id) === state);
    if (found) return found[0];
  }
  return undefined;
}
