// The one place that holds the game: every change goes through `commit`, so it is saved and can be undone.

import { useCallback, useEffect, useState } from 'react';
import { loadState, saveState } from '../engine/persistence';
import { newGame, type GameState } from '../engine/state';

const UNDO_LIMIT = 60;

export function useGame() {
  const [{ s, past }, set] = useState<{ s: GameState; past: GameState[] }>(() => ({ s: loadState() ?? newGame(), past: [] }));
  useEffect(() => saveState(s), [s]);

  const commit = useCallback((next: GameState) => set((g) => (next === g.s ? g : { s: next, past: [...g.past.slice(1 - UNDO_LIMIT), g.s] })), []);
  const undo = useCallback(() => set((g) => (g.past.length ? { s: g.past[g.past.length - 1]!, past: g.past.slice(0, -1) } : g)), []);
  const restart = useCallback(() => set({ s: newGame(), past: [] }), []);
  return { s, commit, undo, restart, canUndo: past.length > 0 };
}
export type Game = ReturnType<typeof useGame>;
