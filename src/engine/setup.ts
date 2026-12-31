// Where every army starts (rulebook p. 16-17) and how many figures each nation has.

import { NATIONS, region, type Nation } from './regions';

/** Figures of one nation. For Sauron, `leader` counts the Nazgûl. */
export interface Figures {
  regular: number;
  elite: number;
  leader: number;
}

export const figures = (regular = 0, elite = 0, leader = 0): Figures => ({ regular, elite, leader });
export const plus = (a: Figures, b: Figures): Figures => figures(a.regular + b.regular, a.elite + b.elite, a.leader + b.leader);
export const minus = (a: Figures, b: Figures): Figures => figures(a.regular - b.regular, a.elite - b.elite, a.leader - b.leader);
/** Army units only: Leaders and Nazgûl are not units. */
export const units = (f: Figures): number => f.regular + f.elite;

/** Starting armies, in the rulebook's order. */
export const START: Record<Nation, Record<string, Figures>> = {
  dwarves: { erebor: figures(1, 2, 1), ered_luin: figures(1), iron_hills: figures(1) },
  elves: { grey_havens: figures(1, 1, 1), rivendell: figures(0, 2, 1), woodland_realm: figures(1, 1, 1), lorien: figures(1, 2, 1) },
  gondor: { minas_tirith: figures(3, 1, 1), dol_amroth: figures(3), osgiliath: figures(2), pelargir: figures(1) },
  north: { bree: figures(1), carrock: figures(1), dale: figures(1, 0, 1), north_downs: figures(0, 1), the_shire: figures(1) },
  rohan: { edoras: figures(1, 1), fords_of_isen: figures(2, 0, 1), helms_deep: figures(1) },
  isengard: { orthanc: figures(4, 1), north_dunland: figures(1), south_dunland: figures(1) },
  sauron: {
    barad_dur: figures(4, 1, 1),
    dol_guldur: figures(5, 1, 1),
    gorgoroth: figures(3),
    minas_morgul: figures(5, 0, 1),
    moria: figures(2),
    mount_gundabad: figures(2),
    nurn: figures(2),
    morannon: figures(5, 0, 1),
  },
  southrons: { far_harad: figures(3, 1), near_harad: figures(3, 1), north_rhun: figures(2), south_rhun: figures(3, 1), umbar: figures(3) },
};

/** What is left over as reinforcements once the board is set up. */
export const REINFORCEMENTS: Record<Nation, Figures> = {
  dwarves: figures(2, 3, 3),
  elves: figures(2, 4, 0),
  gondor: figures(6, 4, 3),
  north: figures(6, 4, 3),
  rohan: figures(6, 4, 3),
  isengard: figures(6, 5, 0),
  sauron: figures(8, 4, 4),
  southrons: figures(10, 3, 0),
};

/** Every figure a nation has in the box. */
export const ALL_FIGURES = Object.fromEntries(
  NATIONS.map((n) => [n, Object.values(START[n]).reduce(plus, REINFORCEMENTS[n])]),
) as Record<Nation, Figures>;

/** The nation whose starting army stands in a region, if any. */
export function starterIn(id: string): Nation | null {
  region(id);
  return NATIONS.find((n) => START[n][id]) ?? null;
}

/** 0 is the top box of the Political Track, 3 is "At War". */
export const START_POLITICS: Record<Nation, { box: number; active: boolean }> = {
  dwarves: { box: 0, active: false },
  elves: { box: 0, active: true },
  gondor: { box: 1, active: false },
  north: { box: 0, active: false },
  rohan: { box: 0, active: false },
  isengard: { box: 2, active: true },
  sauron: { box: 2, active: true },
  southrons: { box: 1, active: true },
};

export const COMPANIONS = ['Gandalf the Grey', 'Strider', 'Legolas', 'Gimli', 'Boromir', 'Meriadoc', 'Peregrin'] as const;
