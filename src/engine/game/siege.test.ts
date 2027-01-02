import { describe, expect, it } from 'vitest';
import { FP, RN, SH, regionName } from './board';
import { siegeFacts, sieges } from './siege';
import { newGame, type Game } from './state';

const MORIA = Array.from({ length: RN }, (_, r) => r).find((r) => regionName(r) === 'Moria')!;
/** One Regular, some Elites and maybe a Leader of the Elves round two Orcs in Moria. */
const moria = (elites: number, leader: number, war = true): Game => {
  const g = newGame(1);
  for (let n = 0; n < 8; n++) { g.reg[n * RN + MORIA] = 0; g.eli[n * RN + MORIA] = 0; g.ldr[n * RN + MORIA] = 0; }
  g.siege[MORIA] = 1; g.reg[6 * RN + MORIA] = 2; g.reg[RN + MORIA] = 1; g.eli[RN + MORIA] = elites; g.ldr[RN + MORIA] = leader;
  if (war) { g.pol[1] = 3; g.act[1] = 1; }
  for (const n of [5, 6, 7]) g.pol[n] = 3;
  return g;
};
const fact = (g: Game, me: 0 | 1, k: string) => Object.fromEntries(siegeFacts(g, me, MORIA).facts)[k];

describe('what a siege means now', () => {
  it('is silent without a siege', () => { expect(sieges(newGame(1), FP)).toEqual([]); });
  it('tells the army outside which dice it may spend, what it rolls and what a second round costs', () => {
    const g = moria(2, 1);
    expect(sieges(g, FP).map((x) => [x.shutIn, x.short])).toEqual([[false, 'Your 3 around their 2']]);
    expect(fact(g, FP, 'Attack')).toBe('Spend an Army die or a Character die: choose Attack, tap Moria, then “Storm the Stronghold”.');
    expect(fact(g, FP, 'Dice')).toContain('You hit only on a 6, and roll 3 dice, with one re-roll.');
    expect(fact(g, FP, 'Rounds')).toContain('You have 2 Elites there.');
    expect(fact(g, FP, 'You win it')).toContain('2 victory points');
  });
  it('says when there is no Leader, no Elite, or no war', () => {
    expect(fact(moria(0, 0), FP, 'Attack')).toContain('A Character die needs a Leader or Companion there.');
    expect(fact(moria(0, 0), FP, 'Rounds')).toContain('no Elite');
    expect(fact(moria(1, 0, false), FP, 'Attack')).toBe('Your troops there cannot attack until their nation is At War (Elves).');
  });
  it('tells the army inside how to hold and how to get out', () => {
    const g = moria(2, 1);
    expect(sieges(g, SH).map((x) => [x.shutIn, x.short])).toEqual([[true, 'Your 2 against 3 outside']]);
    expect(fact(g, SH, 'Attack out')).toContain('Attack the army outside the walls');
    expect(fact(g, SH, 'You lose it')).toContain('2 victory points');
  });
});
