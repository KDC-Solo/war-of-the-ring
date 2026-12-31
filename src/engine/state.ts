// The whole game in one plain object. Every change returns a new object, so undo is just keeping
// the old one.

import { NATIONS, type Nation } from './regions';
import { ALL_FIGURES, COMPANIONS, START, START_POLITICS, minus, plus, starterIn, type Figures } from './setup';

export interface GameState {
  v: 1;
  stage: 'setup' | 'ready';
  /** Which side the person will play; nothing yet means the Free Peoples. */
  side?: 'free' | 'shadow';
  /** The setup step on screen, so a reload comes back to it. */
  step: number;
  /** Setup lines ticked off that are not armies. */
  ticks: string[];
  /** Armies on the board: region, then nation. */
  armies: Record<string, Partial<Record<Nation, Figures>>>;
  /** Figures off the board that can still come in. */
  reserve: Record<Nation, Figures>;
  politics: Record<Nation, { box: number; active: boolean }>;
  fellowship: { region: string; progress: number; hidden: boolean; corruption: number; guide: string; companions: string[] };
}

export function newGame(): GameState {
  return {
    v: 1,
    stage: 'setup',
    step: 0,
    ticks: [],
    armies: {},
    reserve: { ...ALL_FIGURES },
    politics: { ...START_POLITICS },
    fellowship: { region: 'rivendell', progress: 0, hidden: true, corruption: 0, guide: COMPANIONS[0], companions: [...COMPANIONS] },
  };
}

export const isPlaced = (s: GameState, id: string): boolean => {
  const n = starterIn(id);
  return !!n && !!s.armies[id]?.[n];
};

/** Put a region's starting army on the board, out of its nation's figures. */
export function placeStart(s: GameState, id: string): GameState {
  const n = starterIn(id);
  const f = n && START[n][id];
  if (!f || isPlaced(s, id)) return s;
  return {
    ...s,
    armies: { ...s.armies, [id]: { ...s.armies[id], [n]: f } },
    reserve: { ...s.reserve, [n]: minus(s.reserve[n], f) },
  };
}

/** Take a starting army back off the board. */
export function unplaceStart(s: GameState, id: string): GameState {
  const n = starterIn(id);
  const f = n && s.armies[id]?.[n];
  if (!f) return s;
  const { [n]: _gone, ...rest } = s.armies[id] ?? {};
  const armies = { ...s.armies, [id]: rest };
  if (Object.keys(rest).length === 0) delete armies[id];
  return { ...s, armies, reserve: { ...s.reserve, [n]: plus(s.reserve[n], f) } };
}

export const unplaced = (s: GameState, nations: readonly Nation[]): string[] =>
  nations.flatMap((n) => Object.keys(START[n])).filter((id) => !isPlaced(s, id));

export const placeAll = (s: GameState, nations: readonly Nation[]): GameState => unplaced(s, nations).reduce(placeStart, s);

/** Setup is over once every starting army stands on the board. */
export function finishSetup(s: GameState): GameState {
  return unplaced(s, NATIONS).length > 0 ? s : { ...s, stage: 'ready' };
}
