import { describe, expect, it } from 'vitest';
import { NATIONS } from '../regions';
import { quick } from './bot';
import { FP, RN, SH, type Side } from './board';
import { changes, movesOf, standing, type Army, type Change } from './describe';
import { outcome } from './outcome';
import type { Game } from './state';
import { Table, type Save } from './table';

const FAST = { samples: 1, noise: 0 };
/** Someone who answers everything without much thought. */
function play(t: Table): void {
  const s = t.stop;
  if (s.type === 'rival') t.answer(null); else if (s.type === 'dice') t.rollForMe(); else if (s.type === 'pick') t.answer(quick(s.q, t.g));
}
const json = (t: Table): Save => JSON.parse(JSON.stringify(t.save));

/** The armies on a real board, moved by someone who does just what the list says, line by line. */
function byHand(a: Game, list: Change[]): Int8Array[] {
  const piles = [a.reg, a.eli, a.ldr].map((x) => Int8Array.from(x));
  const put = (r: number, army: Army, sign: 1 | -1) => { for (const [n, f] of Object.entries(army)) [f.regular, f.elite, f.leader].forEach((k, i) => {
    const at = NATIONS.indexOf(n as (typeof NATIONS)[number]) * RN + r;
    piles[i]![at]! += sign * k;
    expect(piles[i]![at]).toBeGreaterThanOrEqual(0);
  }); };
  for (const x of list) {
    if (x.c === 'region') { put(x.region, x.off ?? {}, -1); put(x.region, x.on ?? {}, 1); }
    if (x.c === 'move') { put(x.from, x.army, -1); put(x.to, x.army, 1); }
  }
  return piles;
}
const armies = (g: Game): Int8Array[] => [g.reg, g.eli, g.ldr].map((x) => Int8Array.from(x));

describe('your move, and then the answer to it', () => {
  for (const [me, seed] of [[FP, 3], [FP, 12], [SH, 7], [SH, 20]] as [Side, number][]) it(`lists every change once, in the right part (side ${me}, game ${seed})`, () => {
    const t = new Table({ v: 1, seed, turns: [], me }, FAST);
    // How the real board stands, if its owner follows the app and nothing else.
    let real = armies(t.g), pages = 0, last = 0, answered = 0, turn = 0;
    for (let i = 0; i < 260; i++) {
      const { own, deed } = t, base = own?.to ?? t.before;
      if (own) {
        pages++; if (own.ended) last++; if (deed) answered++;
        expect(own.side).toBe(me); expect(own.choice.do).toBe('die');
        expect(armies(own.before)).toEqual(real);
        real = byHand(own.before, changes(own.before, own.to, me, movesOf(own.choice, own.news)));
        expect(real).toEqual(armies(own.to));
        // The app's action comes after it, never in it.
        if (deed) expect(armies(deed.from)).toEqual(armies(own.to));
        expect(own.news.filter((n) => n.n === 'choice')).toHaveLength(1);
      } else expect(armies(t.before)).toEqual(real);
      const list = changes(base, t.g, me, movesOf(deed?.choice ?? null, deed?.news ?? t.news));
      expect(byHand(base, list)).toEqual(armies(t.g));
      // Every place on the list is shown as it stands in the end, and once only.
      const shown = list.flatMap((x) => (x.c === 'region' && !x.later ? [x] : x.c === 'move' ? x.after : []));
      expect(new Set(shown.map((x) => x.region)).size).toBe(shown.length);
      for (const x of shown) expect(x.shadow).toEqual(standing(t.g, SH, x.region));
      for (const d of [own, deed]) if (d) expect(JSON.stringify([outcome(d, me) ?? '', list])).not.toMatch(/undefined|NaN|null/);
      real = armies(t.g); turn = t.g.turn;
      if (t.stop.type === 'over') break;
      play(t);
    }
    expect(turn).toBeGreaterThan(3); expect(pages).toBeGreaterThan(10); expect(answered).toBeGreaterThan(5); if (me === SH) expect(last).toBeGreaterThan(0);
  }, 30000);
  it('is the same after a reload, and waits while an undo is being put right', () => {
    const t = new Table({ v: 1, seed: 8, turns: [], me: SH }, FAST);
    let seen = 0, ends = 0;
    for (let i = 0; i < 160 && t.stop.type !== 'over'; i++) {
      play(t);
      if (!t.own || (i % 3 && !t.own.ended)) continue;
      if (t.own.ended) ends++;
      seen++;
      const again = new Table(json(t), FAST);
      for (const k of ['choice', 'before', 'from', 'to', 'news', 'ended'] as const) expect(again.own?.[k]).toEqual(t.own[k]);
      expect(again.news.slice(again.own!.cut)).toEqual(t.news.slice(t.own.cut));
    }
    expect(seen).toBeGreaterThan(5); expect(ends).toBeGreaterThan(0);
    // Once something is answered, or taken back, it is no longer kept.
    for (const next of [(x: Table) => play(x), (x: Table) => x.undo()]) {
      const x = new Table({ v: 1, seed: 8, turns: [], me: SH }, FAST);
      while (!x.save.own && x.stop.type !== 'over') play(x);
      expect(x.save.own).toBeDefined(); next(x); expect(x.save.own).toBeUndefined();
    }
  }, 30000);
});
