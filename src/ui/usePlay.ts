// The game in progress. The Table changes in place, so a counter tells React when to draw again.

import { useCallback, useState } from 'react';
import type { Skill } from '../engine/game/bot';
import type { Side } from '../engine/game/board';
import { Table, loadGame, saveGame } from '../engine/game/table';

const store = () => { try { return globalThis.localStorage; } catch { return undefined; } };

export function usePlay() {
  const [table, setTable] = useState<Table | null>(() => loadGame(store()));
  const [beat, setBeat] = useState(0);
  const [trouble, setTrouble] = useState<string | null>(null);

  const act = useCallback((t: Table, f: () => void) => {
    try { f(); setTrouble(null); } catch (e) { setTrouble(e instanceof Error ? e.message : 'That did not work.'); }
    saveGame(t, store());
    setBeat((b) => b + 1);
  }, []);
  const start = useCallback((skill: Skill, me: Side) => { const t = Table.start(Math.floor(Math.random() * 2 ** 31), skill, me); saveGame(t, store()); setTable(t); setBeat(0); }, []);
  const end = useCallback(() => { saveGame(null, store()); setTable(null); setTrouble(null); }, []);
  /** Play on with another game: a saved one or one from a file. */
  const adopt = useCallback((t: Table) => { saveGame(t, store()); setTable(t); setTrouble(null); setBeat((b) => b + 1); }, []);
  const answer = useCallback((a: unknown, card?: number | number[]) => { if (table) act(table, () => table.answer(a, card)); }, [table, act]);
  const roll = useCallback(() => { if (table) act(table, () => table.rollForMe()); }, [table, act]);
  const undo = useCallback(() => { if (table) act(table, () => table.undo()); }, [table, act]);
  const tell = useCallback((cards: number[]) => { if (table) act(table, () => table.tell(cards)); }, [table, act]);
  const recount = useCallback((p: 0 | 1, by: 1 | -1) => { if (table) act(table, () => table.recount(p, by)); }, [table, act]);
  const skipCards = useCallback(() => { if (table) act(table, () => table.skipCards()); }, [table, act]);
  return { table, beat, trouble, start, end, adopt, answer, roll, undo, tell, recount, skipCards };
}
export type Play = ReturnType<typeof usePlay>;
