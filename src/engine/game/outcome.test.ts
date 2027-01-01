import { describe, expect, it } from 'vitest';
import type { Act } from './actions';
import { FP, RN, SH, at, type Side } from './board';
import { changes, yours } from './describe';
import { outcome } from './outcome';
import { emptyStack, newGame, type Game } from './state';
import type { News } from './table';

const SAURON = 6, ELVES = 1;
const set = (g: Game, r: number, n: number, reg: number, eli = 0, ldr = 0) => { for (let k = 0; k < 8; k++) g.reg[k * RN + r] = g.eli[k * RN + r] = g.ldr[k * RN + r] = 0; add(g, r, n, reg, eli, ldr); };
const add = (g: Game, r: number, n: number, reg: number, eli = 0, ldr = 0) => { const i = n * RN + r; g.reg[i] = reg; g.eli[i] = eli; g.ldr[i] = ldr; };
function after(act: Act, before: (g: Game) => void, then: (g: Game) => void, { side = FP as Side, me = FP as Side, news = [] as News[], ended = false } = {}) {
  const from = newGame(1), to = newGame(1);
  before(from); before(to); then(to);
  const o = outcome({ side, choice: { do: 'die', die: 'army', act }, from, to, news, ended }, me);
  return o && [o.title, ...o.lines];
}
const moria = at('moria'), dale = at('dale');
const storm: Act = { a: 'attack', from: moria, to: moria, army: { ...emptyStack(), reg: [0, 2, 0, 0, 0, 0, 0, 0] } };
const besieged = (g: Game) => { set(g, moria, ELVES, 3); add(g, moria, SAURON, 1, 0, 2); g.siege[moria] = 1; };

describe('what a move came to', () => {
  it('leads with a captured Stronghold and its points', () => {
    const won = (g: Game) => { add(g, moria, SAURON, 0); g.siege[moria] = 0; g.ctrl[moria] = FP; };
    expect(after(storm, besieged, won)).toEqual(['You captured Moria', 'You lost nothing.', 'The Shadow lost 1 Regular and 2 Nazgûl.', '+2 points: you have 2 now, and 4 win the game.']);
    expect(after(storm, besieged, won, { me: SH })).toEqual(['The Free Peoples captured Moria', 'You lost 1 Regular and 2 Nazgûl.', 'The Free Peoples lost nothing.', '+2 points: the Free Peoples have 2 now, and 4 win the game.']);
  });
  it('tells Elites who became Regulars from those who fell', () => {
    const act: Act = { ...storm, army: { ...emptyStack(), eli: [0, 2, 0, 0, 0, 0, 0, 0] } } as Act;
    expect(after(act, (g) => { besieged(g); add(g, moria, ELVES, 1, 2); }, (g) => add(g, moria, ELVES, 3, 0))).toEqual(['Moria still holds out', 'Your side: 2 Elites became Regulars.', 'The Shadow lost nothing.']);
  });
  it('knows a won field, a siege, and an attack that failed', () => {
    const act: Act = { a: 'attack', from: at('vale_of_the_carnen'), to: dale, army: { ...emptyStack(), reg: [0, 0, 0, 0, 0, 0, 2, 0] } };
    const start = (g: Game) => { set(g, at('vale_of_the_carnen'), SAURON, 2); set(g, dale, 3, 1); };
    const was = (then: (g: Game) => void) => after(act, start, then, { side: SH })![0];
    expect(was((g) => add(g, dale, 3, 0))).toBe('The Shadow won the battle at Dale');
    expect(was((g) => { g.siege[dale] = 1; })).toBe('Dale is under siege');
    expect(was((g) => add(g, at('vale_of_the_carnen'), SAURON, 0))).toBe('The Shadow’s attack on Dale failed');
    expect(was(() => {})).toBe('Dale holds');
    expect(was((g) => { add(g, dale, 3, 0); add(g, at('vale_of_the_carnen'), SAURON, 0); })).toBe('Both armies fell at Dale');
    expect(after({ a: 'diplomacy', nation: 1 }, (g) => { g.pol[1] = 2; }, (g) => { g.pol[1] = 3; })![0]).toBe('Elves are now At War');
  });
  it('follows the Fellowship', () => {
    const tile: News = { n: 'tile', tile: 0 };
    expect(after({ a: 'walk' }, () => {}, (g) => { g.progress = 1; })).toEqual(['The Fellowship moved unseen']);
    expect(after({ a: 'walk' }, () => {}, (g) => { g.progress = 1; g.corruption = 2; }, { news: [tile] })).toEqual(['The Hunt found the Fellowship', 'Corruption went up by 2, to 2 of 12.']);
    expect(after({ a: 'walk' }, () => {}, (g) => { g.hidden = false; }, { news: [tile] })![0]).toBe('The Fellowship was revealed');
    expect(after({ a: 'skip' }, (g) => { g.mordor = 1; }, (g) => { g.corruption = 1; }, { ended: true })!.join()).toContain('did not move in Mordor');
  });
  it('says nothing when the move speaks for itself, and talks to you about your own', () => {
    expect(after({ a: 'draw', pile: 0 }, () => {}, () => {})).toBeNull();
    expect(yours('Moves an army')).toBe('You move an army'); expect(yours('Battle at Moria')).toBe('Battle at Moria');
  });
});

describe('the list of things to do by hand', () => {
  const from = at('far_harad'), to = at('west_harondor');
  it('names a move as a move', () => {
    const a = newGame(1), b = newGame(1);
    add(a, from, 7, 3, 1); add(a, to, 7, 2, 1); add(b, from, 7, 1); add(b, to, 7, 4, 2);
    const l = changes(a, b);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ c: 'move', from, to, army: { southrons: { regular: 2, elite: 1, leader: 0 } } });
  });
  it('takes the fallen off first, says where they go, then moves the rest', () => {
    const a = newGame(1), b = newGame(1);
    add(a, from, 7, 5); add(a, to, 2, 1); add(b, from, 7, 0); add(b, to, 7, 3); add(b, to, 2, 0);
    b.resR[7]! += 2; b.deadR[2]! += 1;
    const l = changes(a, b, FP, [{ side: SH, from, to }]);
    expect(l.slice(0, 3).map((x) => x.c)).toEqual(['region', 'region', 'move']);
    expect(JSON.stringify(l)).toMatch(/can be used again.*Figures you lose are out of the game|Figures you lose are out of the game.*can be used again/);
  });
});
