import { describe, expect, it } from 'vitest';
import type { Choice } from './actions';
import { quick } from './bot';
import { FP } from './board';
import { pileOf } from './cardlist';
import { cardProblem } from './cards';
import { random, type Game } from './state';
import { Table, possibleCards, type Save } from './table';
import { check } from './testkit';

const FAST = { samples: 1, noise: 0 };
/** Someone at the table: rolls dice, plays cards the app did not know about, and now and then takes a move back. */
function person(t: Table, luck: Game, undos = 0): void {
  const any = <T,>(l: readonly T[]) => l[Math.floor(random(luck) * l.length)]!;
  const s = t.stop;
  if (undos && t.canUndo && random(luck) < undos) return t.undo();
  if (s.type === 'shadow') return t.answer(null);
  if (s.type === 'dice') return t.rollForMe();
  if (s.type !== 'pick') return;
  const q = s.q;
  if (q.why === 'action') {
    const cards = possibleCards(t.g, t.shown).filter((c) => !cardProblem(t.g, FP, c));
    if (cards.length && t.g.dice[FP].includes('event') && random(luck) < 0.8) { const card = any(cards); return t.answer({ do: 'die', die: 'event', act: { a: 'card', card } }, card); }
    const walk = (q.options as Choice[]).filter((c) => c.do === 'die' && (c.act.a === 'walk' || c.act.a === 'hide'));
    return t.answer(walk.length && random(luck) < 0.5 ? walk[0] : any(q.options));
  }
  if (q.why === 'combat_card') {
    const real = possibleCards(t.g, t.shown).filter((c) => (q.options as number[]).includes(c));
    if (real.length && random(luck) < 0.5) { const c = any(real); return t.answer(c, c); }
    return t.answer(-1);
  }
  if (q.why === 'next_card') return t.answer(-1);
  t.answer(random(luck) < 0.6 ? quick(q, t.g) : any(q.options));
}
const json = (t: Table): Save => JSON.parse(JSON.stringify(t.save));

describe('a game at the table', () => {
  it('stops only when the person is needed, and keeps the board legal', () => {
    for (const seed of [3, 4]) {
      const t = new Table({ v: 1, seed, turns: [] }, FAST), luck = structuredClone(t.g);
      const kinds = new Set<string>();
      for (let i = 0; i < 900 && t.stop.type !== 'over' && t.g.turn < 16; i++) {
        kinds.add(t.stop.type === 'pick' ? t.stop.q.why : t.stop.type);
        if (t.stop.type === 'pick') { expect(t.stop.q.side).toBe(FP); if (t.stop.q.why === 'action') check(t.g); }
        person(t, luck);
      }
      expect(t.g.turn).toBeGreaterThan(5);
      expect([...kinds]).toEqual(expect.arrayContaining(['action', 'shadow', 'dice', 'declare']));
    }
  }, 60000);
  it('comes back the same after a reload, at any moment', () => {
    const t = new Table({ v: 1, seed: 8, turns: [] }, FAST), luck = structuredClone(t.g);
    for (let i = 0; i < 160 && t.stop.type !== 'over'; i++) {
      person(t, luck);
      if (i % 5) continue;
      const again = new Table(json(t), FAST);
      expect(again.g).toEqual(t.g);
      expect(again.stop).toEqual(t.stop);
      expect(again.news).toEqual(t.news);
      expect(again.before).toEqual(t.before);
      // And it goes on the same way.
      if (t.stop.type === 'shadow' || t.stop.type === 'dice') {
        const one = new Table(json(t), FAST), two = new Table(json(t), FAST);
        for (const x of [one, two]) if (x.stop.type === 'dice') x.rollForMe(); else x.answer(null);
        expect(one.g).toEqual(two.g);
      }
    }
  }, 60000);
  it('takes back one step at a time, all the way to the start', () => {
    const t = new Table({ v: 1, seed: 9, turns: [] }, FAST), luck = structuredClone(t.g);
    const trail: { g: unknown; stop: unknown }[] = [];
    for (let i = 0; i < 70; i++) { trail.push(structuredClone({ g: t.g, stop: t.stop })); person(t, luck); }
    while (trail.length) {
      t.undo();
      const was = trail.pop()!;
      expect(t.g).toEqual(was.g);
      expect(t.stop).toEqual(was.stop);
    }
    expect(t.canUndo).toBe(false);
  }, 60000);
  it('takes any card the person shows, but no card twice and none from a deck they do not hold', () => {
    const t = new Table({ v: 1, seed: 10, turns: [] }, FAST);
    while (!(t.stop.type === 'pick' && t.stop.q.why === 'action')) person(t, structuredClone(t.g));
    expect(t.g.hands[FP].map(pileOf).sort()).toEqual([0, 1]);
    const real = 11; // Bilbo's Song, wherever the app had put it
    t.g.dice[FP] = ['event', 'event'];
    const act: Choice = { do: 'die', die: 'event', act: { a: 'card', card: real } };
    t.answer(act, real);
    expect(t.shown.has(real)).toBe(true);
    expect(t.g.hands[FP].filter((c) => pileOf(c) === 1)).toHaveLength(1);
    expect(possibleCards(t.g, t.shown)).not.toContain(real);
  }, 60000);
  it('keeps the Shadow’s Combat card face down until you have chosen', () => {
    let seen = 0;
    for (let seed = 20; seed < 40 && !seen; seed++) {
      const t = new Table({ v: 1, seed, turns: [] }, FAST), luck = structuredClone(t.g);
      for (let i = 0; i < 260 && t.stop.type !== 'over' && !seen; i++) {
        if (t.stop.type === 'pick' && t.stop.q.why === 'combat_card') {
          const { facing } = t.stop.q.about as { facing: number };
          if (facing >= 0) { seen++; expect(JSON.stringify(t.news.filter((n) => n.n === 'cards').slice(-1))).not.toContain('"why":"combat_card"'); expect(t.news.some((n) => n.n === 'pick' && n.q.why === 'combat_card')).toBe(false); }
        }
        person(t, luck);
      }
    }
    expect(seen).toBeGreaterThan(0);
  }, 60000);
});

it('keeps the chosen difficulty with the saved game', () => {
  const t = Table.start(5, 'easy');
  expect(json(t).skill).toBe('easy');
  expect(new Table(json(t)).stop).toEqual(t.stop);
});
