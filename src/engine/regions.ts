// The 105 regions and their borders. The data comes from data/regions.json, which was read from the
// board and then checked region by region against the real thing.

import raw from '../../data/regions.json';

export type Nation = 'dwarves' | 'elves' | 'gondor' | 'north' | 'rohan' | 'isengard' | 'sauron' | 'southrons';
export type Side = 'free' | 'shadow';
export type Settlement = 'stronghold' | 'city' | 'town';

export interface Region {
  id: string;
  name: string;
  nation: Nation | null;
  settlement: Settlement | null;
  /** Osgiliath and the Fords of Isen. */
  fortification: boolean;
  /** Regions an army can move to. */
  adjacent: string[];
  /** Regions that touch this one across a black line: not adjacent for any purpose. */
  blocked: string[];
}

export const FREE_NATIONS = ['dwarves', 'elves', 'gondor', 'north', 'rohan'] as const satisfies readonly Nation[];
export const SHADOW_NATIONS = ['isengard', 'sauron', 'southrons'] as const satisfies readonly Nation[];
export const NATIONS: readonly Nation[] = [...FREE_NATIONS, ...SHADOW_NATIONS];

export const NATION_NAME: Record<Nation, string> = {
  dwarves: 'Dwarves',
  elves: 'Elves',
  gondor: 'Gondor',
  north: 'The North',
  rohan: 'Rohan',
  isengard: 'Isengard',
  sauron: 'Sauron',
  southrons: 'Southrons & Easterlings',
};

export const sideOf = (n: Nation): Side => ((FREE_NATIONS as readonly Nation[]).includes(n) ? 'free' : 'shadow');

export const REGIONS: Record<string, Region> = Object.fromEntries(
  raw.regions.map((r) => [
    r.id,
    {
      id: r.id,
      name: r.name,
      nation: r.nation as Nation | null,
      settlement: r.settlement as Settlement | null,
      fortification: r.fortification,
      adjacent: r.adjacent,
      blocked: raw.blocked.flatMap((b) => (b.a === r.id ? [b.b] : b.b === r.id ? [b.a] : [])),
    },
  ]),
);
export const REGION_IDS = Object.keys(REGIONS);

export function region(id: string): Region {
  const r = REGIONS[id];
  if (!r) throw new Error(`Unknown region: ${id}`);
  return r;
}
