import { describe, expect, it } from 'vitest';
import shapes from '../data/shapes.json';
import { NATIONS, REGIONS, REGION_IDS, region } from './regions';

describe('the board', () => {
  it('has the counts checked on the real board: 105 regions, 232 open borders, 51 blocked', () => {
    expect(REGION_IDS).toHaveLength(105);
    expect(REGION_IDS.reduce((n, id) => n + region(id).adjacent.length, 0) / 2).toBe(232);
    expect(REGION_IDS.reduce((n, id) => n + region(id).blocked.length, 0) / 2).toBe(51);
  });

  it('lists every border from both sides, and never as open and blocked at once', () => {
    for (const r of Object.values(REGIONS)) {
      for (const a of r.adjacent) expect(region(a).adjacent).toContain(r.id);
      for (const b of r.blocked) expect(region(b).blocked).toContain(r.id);
      expect(r.adjacent.filter((a) => r.blocked.includes(a))).toEqual([]);
    }
  });

  it('can be walked from end to end', () => {
    const seen = new Set(['the_shire']);
    for (const id of seen) for (const a of region(id).adjacent) seen.add(a);
    expect(seen.size).toBe(105);
  });

  it('gives every nation a stronghold except the ones that only have towns and cities', () => {
    const with_ = NATIONS.filter((n) => REGION_IDS.some((id) => region(id).nation === n && region(id).settlement === 'stronghold'));
    expect(with_).toEqual(['dwarves', 'elves', 'gondor', 'rohan', 'isengard', 'sauron', 'southrons']);
  });
});

describe('the drawn map', () => {
  type Border = [string, string, string, number[]];
  const borders = shapes.borders as unknown as Border[];
  const outlines = shapes.outlines as Record<string, number[][]>;

  it('draws one closed outline for every region', () => {
    for (const id of REGION_IDS) {
      const rings = outlines[id];
      expect(rings, id).toHaveLength(1);
      const pts = rings![0]!.map((i) => {
        const p = borders[Math.abs(i) - 1]![3];
        const ends = [p.slice(0, 2), p.slice(-2)];
        return i > 0 ? ends : ends.reverse();
      });
      pts.forEach((e, i) => expect(e[1], id).toEqual(pts[(i + 1) % pts.length]![0]));
    }
  });

  it('shows exactly the open and blocked borders of the checked list', () => {
    const pairs = (kinds: string[]) => [...new Set(borders.filter((b) => kinds.includes(b[2])).map((b) => [b[0], b[1]].sort().join('|')))].sort();
    const list = (k: 'adjacent' | 'blocked') => [...new Set(REGION_IDS.flatMap((id) => region(id)[k].map((o) => [id, o].sort().join('|'))))].sort();
    expect(pairs(['open', 'river'])).toEqual(list('adjacent'));
    expect(pairs(['blocked'])).toEqual(list('blocked'));
  });
});
