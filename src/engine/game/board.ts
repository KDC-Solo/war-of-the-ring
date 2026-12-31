// The board as numbers, so the rules can run thousands of games quickly.

import { NATIONS, REGIONS, REGION_IDS } from '../regions';

export const FP = 0;
export const SH = 1;
export type Side = 0 | 1;
export const other = (s: Side): Side => (s === FP ? SH : FP);

/** Nations are numbered in this order; 0-4 are the Free Peoples. */
export const N = 8;
export const DWARVES = 0, ELVES = 1, GONDOR = 2, NORTH = 3, ROHAN = 4, ISENGARD = 5, SAURON = 6, SOUTHRONS = 7;
export const natSide = (n: number): Side => (n < 5 ? FP : SH);
export const NATS: Record<Side, readonly number[]> = { 0: [0, 1, 2, 3, 4], 1: [5, 6, 7] };

export const RN = REGION_IDS.length;
const index = new Map(REGION_IDS.map((id, i) => [id, i]));
export function at(id: string): number {
  const i = index.get(id);
  if (i === undefined) throw new Error(`Unknown region: ${id}`);
  return i;
}
export const regionName = (r: number): string => REGIONS[REGION_IDS[r]!]!.name;

export const ADJ: readonly (readonly number[])[] = REGION_IDS.map((id) => REGIONS[id]!.adjacent.map(at));
/** The nation a region belongs to, or -1. */
export const NAT: readonly number[] = REGION_IDS.map((id) => { const n = REGIONS[id]!.nation; return n ? NATIONS.indexOf(n) : -1; });
export const TOWN = 1, CITY = 2, STRONGHOLD = 3;
const KIND = { town: TOWN, city: CITY, stronghold: STRONGHOLD } as const;
export const SET: readonly number[] = REGION_IDS.map((id) => { const s = REGIONS[id]!.settlement; return s ? KIND[s] : 0; });
export const FORT: readonly boolean[] = REGION_IDS.map((id) => REGIONS[id]!.fortification);
export const VP: readonly number[] = SET.map((s) => (s === CITY ? 1 : s === STRONGHOLD ? 2 : 0));
/** The side a settlement belongs to at the start, or -1. */
export const HOME: readonly number[] = SET.map((s, r) => (s ? natSide(NAT[r]!) : -1));
/** Each nation's settlements. */
export const SETTLEMENTS: readonly (readonly number[])[] = Array.from({ length: N }, (_, n) => SET.flatMap((s, r) => (s && NAT[r] === n ? [r] : [])));

/** Steps between any two regions over open borders. */
export const DIST: readonly Uint8Array[] = ADJ.map((_, from) => {
  const d = new Uint8Array(RN).fill(255);
  d[from] = 0;
  const q = [from];
  for (const x of q) for (const y of ADJ[x]!) if (d[y] === 255) { d[y] = d[x]! + 1; q.push(y); }
  return d;
});

export const RIVENDELL = at('rivendell'), MORANNON = at('morannon'), MINAS_MORGUL = at('minas_morgul'), ORTHANC = at('orthanc'), FANGORN = at('fangorn');
export const ARAGORN_CITIES: readonly number[] = ['minas_tirith', 'dol_amroth', 'pelargir'].map(at);

export const MORIA = at('moria'), MINAS_TIRITH = at('minas_tirith'), EDORAS = at('edoras'), HELMS_DEEP = at('helms_deep'), LORIEN = at('lorien');
/** Regions on the sea in the west. */
export const COAST: readonly number[] = ['forlindon', 'north_ered_luin', 'grey_havens', 'harlindon', 'south_ered_luin', 'evendim', 'arnor', 'minhiriath',
  'enedwaith', 'druwaith_iaur', 'andrast', 'anfalas', 'lamedon', 'dol_amroth', 'pelargir', 'west_harondor', 'umbar'].map(at);
/** Southron regions on the eastern edge of the map. */
export const EAST_EDGE: readonly number[] = ['east_rhun', 'south_rhun', 'khand', 'far_harad'].map(at);
