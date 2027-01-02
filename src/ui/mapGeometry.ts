// Turns the traced borders (src/data/shapes.json) into drawable paths, and works out where the
// hand-drawn details go: peaks along the borders nobody can cross, trees in the forests.

import shapes from '../data/shapes.json';
import { REGION_IDS, region, type Nation } from '../engine/regions';

export type Pt = [number, number];
type BorderKind = 'open' | 'river' | 'blocked' | 'coast' | 'edge';
type RawBorder = [string, string, BorderKind, number[]];

export const MAP_W = shapes.size[0]!;
export const MAP_H = shapes.size[1]!;

const pairs = (flat: number[]): Pt[] => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i]!, flat[2 * i + 1]!]);
export const BORDERS = (shapes.borders as unknown as RawBorder[]).map(([a, b, kind, flat]) => ({ a, b, kind, pts: pairs(flat) }));
export type Border = (typeof BORDERS)[number];

export const pathOf = (pts: Pt[], close = false): string => `M${pts.map((p) => p.join(' ')).join('L')}${close ? 'Z' : ''}`;

const ringPoints = (ring: number[]): Pt[] =>
  ring.flatMap((i) => {
    const p = BORDERS[Math.abs(i) - 1]!.pts;
    return (i > 0 ? p : [...p].reverse()).slice(1);
  });
const outlines = shapes.outlines as Record<string, number[][]>;
const rings = (id: string): Pt[][] => outlines[id]!.map(ringPoints);
export const outlinePath = (id: string): string => rings(id).map((r) => pathOf(r, true)).join('');

export interface Area {
  id: string;
  d: string;
  ring: Pt[];
  label: Pt;
  box: { x0: number; y0: number; x1: number; y1: number };
}

const labels = shapes.labels as unknown as Record<string, Pt>;
export const AREA: Record<string, Area> = Object.fromEntries(
  REGION_IDS.map((id) => {
    const ring = rings(id)[0]!;
    const xs = ring.map((p) => p[0]);
    const ys = ring.map((p) => p[1]);
    return [id, { id, d: outlinePath(id), ring, label: labels[id]!, box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } }];
  }),
);
export const AREAS = Object.values(AREA);
export const area = (id: string): Area => AREA[id]!;

/** Lines that meet end to end, joined into longer ones, so a striped line runs on evenly past the joins. */
function joined(lines: Pt[][]): Pt[][] {
  const left = lines.map((l) => [...l]), out: Pt[][] = [], same = (p: Pt, q: Pt) => p[0] === q[0] && p[1] === q[1];
  while (left.length) {
    let run = left.pop()!;
    for (;;) {
      const end = run[run.length - 1]!, i = same(run[0]!, end) ? -1 : left.findIndex((l) => same(l[0]!, end) || same(l[l.length - 1]!, end));
      if (i < 0) { if (same(run[0]!, end) || !left.some((l) => same(l[0]!, run[0]!) || same(l[l.length - 1]!, run[0]!))) break; run = run.reverse(); continue; }
      const next = left.splice(i, 1)[0]!;
      run = [...run, ...(same(next[0]!, end) ? next : next.reverse()).slice(1)];
    }
    out.push(run);
  }
  return out;
}

/** The lines round some regions. A border two of them share is drawn once; one that `but` also has is left out. */
export function linesRound(ids: ReadonlySet<string>, but: ReadonlySet<string> = new Set()): Pt[][] {
  const ours = BORDERS.filter((b) => (ids.has(b.a) || ids.has(b.b)) && !but.has(b.a) && !but.has(b.b)), shared = (b: Border) => ids.has(b.a) && ids.has(b.b);
  return [...joined(ours.filter((b) => !shared(b)).map((b) => b.pts)), ...joined(ours.filter(shared).map((b) => b.pts))];
}

/** The outer frontier of each nation, for the coloured band along its inside edge. */
export function frontier(id: string): string {
  const n = region(id).nation;
  const other = (b: Border) => (b.a === id ? b.b : b.a);
  const nationOf = (x: string): Nation | null => (AREA[x] ? region(x).nation : null);
  return BORDERS.filter((b) => b.kind !== 'edge' && (b.a === id || b.b === id) && nationOf(other(b)) !== n)
    .map((b) => pathOf(b.pts))
    .join('');
}

export function inside([x, y]: Pt, ring: Pt[]): boolean {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on;
  }
  return on;
}

/** Same "random" number for the same place every time, so the art never jumps about. */
const noise = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Points every `gap` units along a line. */
function along(pts: Pt[], gap: number): Pt[] {
  const out: Pt[] = [];
  let left = gap / 2;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!;
    const [bx, by] = pts[i]!;
    const len = Math.hypot(bx - ax, by - ay);
    let at = left;
    for (; at <= len; at += gap) out.push([ax + ((bx - ax) * at) / len, ay + ((by - ay) * at) / len]);
    left = at - len;
  }
  return out;
}

// Room kept clear for a region's name and pieces.
const clear = ([x, y]: Pt, w = 25, up = 34, down = 7) =>
  !AREAS.some((a) => {
    const top = region(a.id).settlement || region(a.id).fortification ? up : 8;
    return Math.abs(x - a.label[0]) < w && y > a.label[1] - top && y < a.label[1] + down + 4;
  });

export interface Peak { x: number; y: number; s: number }
/** Ranges inside regions, drawn for looks: [from, to] lines in map units. */
const RANGES: Pt[][] = [
  [[838, 118], [905, 124]], [[655, 455], [690, 470]], [[720, 430], [765, 436]], [[210, 60], [265, 66]], [[235, 92], [285, 98]],
  [[262, 178], [276, 190]], [[380, 142], [400, 162]], [[395, 214], [412, 232]], [[950, 520], [1000, 524]], [[1040, 540], [1100, 536]],
  [[1010, 768], [1080, 742]], [[570, 560], [600, 572]], [[860, 370], [885, 400]], [[330, 306], [350, 312]], [[90, 316], [135, 344]],
  [[500, 100], [520, 116]], [[560, 40], [640, 44]], [[318, 76], [360, 84]], [[660, 58], [700, 60]], [[785, 620], [800, 690]],
];
export const PEAKS: Peak[] = [
  ...BORDERS.filter((b) => b.kind === 'blocked').flatMap((b) => along(b.pts, 8.5)).map(([x, y]) => ({ x, y: y + 2, s: 0.85 + noise(x, y) * 0.5 })),
  ...RANGES.flatMap((r) => along(r, 10)).map(([x, y]) => ({ x, y: y + (noise(y, x) - 0.5) * 8, s: 0.7 + noise(x, y) * 0.45 })),
]
  .filter((p) => clear([p.x, p.y], 22, 30, 5))
  .sort((a, b) => a.y - b.y);

const WOODS: { in: string; from?: Pt; r?: number }[] = [
  ...['western_mirkwood', 'woodland_realm', 'old_forest_road', 'narrows_of_the_forest', 'eastern_mirkwood', 'southern_mirkwood', 'dol_guldur'].map((id) => ({ in: id })),
  { in: 'northern_mirkwood', from: [660, 122], r: 34 },
  { in: 'fangorn', from: [526, 416], r: 36 },
  { in: 'old_forest', from: [283, 236], r: 17 },
  { in: 'druadan_forest', from: [649, 592], r: 13 },
  { in: 'folde', from: [620, 580], r: 13 },
  { in: 'harlindon', from: [98, 310], r: 22 },
  { in: 'minhiriath', from: [166, 398], r: 22 },
  { in: 'south_dunland', from: [424, 424], r: 15 },
  { in: 'bree', from: [345, 165], r: 7 },
  { in: 'lorien', from: [560, 330], r: 22 },
  { in: 'forlindon', from: [84, 142], r: 12 },
  { in: 'weather_hills', from: [373, 143], r: 9 },
];
export const TREES: Peak[] = WOODS.flatMap((w) => {
  const a = area(w.in);
  const out: Peak[] = [];
  const step = 6.4;
  for (let gy = a.box.y0; gy < a.box.y1; gy += step * 0.8) {
    for (let gx = a.box.x0; gx < a.box.x1; gx += step) {
      const p: Pt = [gx + (noise(gx, gy) - 0.5) * 5, gy + (noise(gy, gx) - 0.5) * 4];
      if (w.from && w.r && Math.hypot(p[0] - w.from[0], (p[1] - w.from[1]) * 1.15) > w.r * (0.8 + noise(gx, 3) * 0.3)) continue;
      const room = [[0, 0], [-4, 0], [4, 0], [0, -5], [0, 3]].every(([dx, dy]) => inside([p[0] + dx!, p[1] + dy!], a.ring));
      if (room && clear(p, 26, 33, 4)) out.push({ x: p[0], y: p[1], s: 0.8 + noise(gx + 1, gy) * 0.45 });
    }
  }
  return out;
}).sort((a, b) => a.y - b.y);
