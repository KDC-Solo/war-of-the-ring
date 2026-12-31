// The game's numbers, turned into what the map draws.

import { FP, HOME, RN, SH, other, type Side } from '../engine/game/board';
import { idOf, peopleAt, standing, who } from '../engine/game/describe';
import { unitsAt, type Game } from '../engine/game/state';
import type { Army, BoardView, Person } from './BoardMap';

const SHORT = ['GG', 'St', 'Le', 'Gi', 'Bo', 'Me', 'Pi', 'GW', 'Ar', 'Sa', 'WK', 'Mo'];
export const sideName = (s: Side): 'free' | 'shadow' => (s === FP ? 'free' : 'shadow');

export function boardView(g: Game): BoardView {
  const armies: Record<string, Army> = {}, inside: Record<string, Army> = {}, people: Record<string, Person[]> = {}, taken: Record<string, 'free' | 'shadow'> = {};
  for (let r = 0; r < RN; r++) {
    const id = idOf(r);
    if (g.siege[r]) {
      const shut = g.ctrl[r] as Side;
      inside[id] = standing(g, shut, r); armies[id] = standing(g, other(shut), r);
    } else {
      // Nazgûl can stand alone, so look at figures and not only units.
      const side = unitsAt(g, FP, r) > 0 ? FP : SH, a = standing(g, side, r);
      if (Object.keys(a).length) armies[id] = a;
    }
    const here = [...peopleAt(g, FP, r), ...peopleAt(g, SH, r)];
    if (here.length) people[id] = here.map((i) => ({ short: SHORT[i]!, name: who(i), side: i < 9 ? 'free' : 'shadow' }));
    if (HOME[r] !== -1 && g.ctrl[r] !== HOME[r]) taken[id] = sideName(g.ctrl[r] as Side);
  }
  return { armies, inside, people, taken, fellowship: { region: idOf(g.region), mordor: g.mordor } };
}
