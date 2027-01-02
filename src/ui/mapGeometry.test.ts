import { describe, expect, it } from 'vitest';
import { REGION_IDS, region } from '../engine/regions';
import { BORDERS, linesRound, type Pt } from './mapGeometry';

const long = (ls: Pt[][]) => ls.reduce((t, l) => t + l.slice(1).reduce((u, p, i) => u + Math.hypot(p[0] - l[i]![0], p[1] - l[i]![1]), 0), 0);
const closed = (l: Pt[]) => l[0]![0] === l[l.length - 1]![0] && l[0]![1] === l[l.length - 1]![1];

describe('the line round lit regions', () => {
  it('closes round every region', () => {
    for (const id of REGION_IDS) for (const l of linesRound(new Set([id]))) expect(closed(l), id).toBe(true);
  });
  it('draws a shared border once, and leaves the ones of a chosen region to it', () => {
    for (const id of REGION_IDS) {
      const near = region(id).adjacent, lit = new Set([id, ...near]), mine = new Set([id]);
      const want = (but: Set<string>) => long(BORDERS.filter((b) => (lit.has(b.a) || lit.has(b.b)) && !but.has(b.a) && !but.has(b.b)).map((b) => b.pts));
      expect(long(linesRound(lit))).toBeCloseTo(want(new Set()), 3);
      expect(long(linesRound(new Set(near), mine)) + long(linesRound(mine))).toBeCloseTo(want(new Set()), 3);
    }
  });
});
