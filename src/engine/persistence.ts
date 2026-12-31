// The game is kept in the browser, so closing the app never loses it.

import { NATIONS, REGIONS, type Nation } from './regions';
import type { Figures } from './setup';
import type { GameState } from './state';

export const STORAGE_KEY = 'wotr.state.v1';

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const count = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
const isFigures = (x: unknown): x is Figures => isObj(x) && count(x.regular) && count(x.elite) && count(x.leader);

/** A save from another version, or a damaged one, must never blank the screen. */
export function readState(x: unknown): GameState | null {
  if (!isObj(x) || x.v !== 1 || (x.stage !== 'setup' && x.stage !== 'ready') || (x.side !== undefined && x.side !== 'free' && x.side !== 'shadow') || !count(x.step)) return null;
  const { ticks, armies, reserve, politics, fellowship } = x;
  if (!Array.isArray(ticks) || !isObj(armies) || !isObj(reserve) || !isObj(politics) || !isObj(fellowship)) return null;
  if (typeof fellowship.region !== 'string' || !REGIONS[fellowship.region] || !Array.isArray(fellowship.companions)) return null;
  for (const n of NATIONS) {
    const p = politics[n];
    if (!isFigures(reserve[n]) || !isObj(p) || !count(p.box) || typeof p.active !== 'boolean') return null;
  }
  for (const [id, army] of Object.entries(armies)) {
    if (!REGIONS[id] || !isObj(army)) return null;
    for (const [n, f] of Object.entries(army)) if (!NATIONS.includes(n as Nation) || !isFigures(f)) return null;
  }
  return x as unknown as GameState;
}

const store = (): Storage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};

export function loadState(storage = store()): GameState | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? readState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveState(s: GameState, storage = store()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* private mode or full: the game still runs, it just won't survive a reload */
  }
}
