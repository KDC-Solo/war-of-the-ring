import { describe, expect, it } from 'vitest';
import type { Choice } from './actions';
import { bot, match, randomPlayer, type Player } from './bot';
import { FP, SH, other, type Side } from './board';
import { pileOf } from './cardlist';
import { newGame, shuffle, type Game } from './state';
import { check } from './testkit';

const FAST = { samples: 2, noise: 0 };

/** Swap everything `side` cannot see for something else that looks the same from where it sits. */
function disguise(g: Game, side: Side): void {
  const o = other(side);
  g.seed ^= 0x5bd1e995;
  for (const p of [0, 1] as const) {
    shuffle(g, g.piles[side][p]);
    const slots = g.hands[o].flatMap((c, k) => (pileOf(c) === p ? [k] : []));
    const all = shuffle(g, [...slots.map((k) => g.hands[o][k]!), ...g.piles[o][p]]);
    for (const k of slots) g.hands[o][k] = all.pop()!;
    g.piles[o][p] = all;
  }
}

describe('the bots', () => {
  it('play whole legal games against each other', () => {
    for (const seed of [11, 12]) {
      const watch = (p: Player): Player => ({ ...p, decide: (q, g) => { if (q.why === 'action') check(g); return p.decide(q, g); } });
      const g = match(newGame(seed), [watch(bot(FP, seed, FAST)), watch(bot(SH, seed, FAST))], 30);
      check(g);
      expect(g.turn).toBeGreaterThan(4);
    }
  }, 60000);
  it('beat a random player from either side', () => {
    let won = 0;
    for (const seed of [21, 22, 23]) {
      if (match(newGame(seed), [bot(FP, seed, FAST), randomPlayer(seed)], 60).winner === FP) won++;
      if (match(newGame(seed), [randomPlayer(seed), bot(SH, seed, FAST)], 60).winner === SH) won++;
    }
    expect(won).toBeGreaterThanOrEqual(5);
  }, 60000);
  it('play the same game again from the same seed', () => {
    const one = () => match(newGame(5), [bot(FP, 1, FAST), bot(SH, 2, FAST)], 4);
    expect(one()).toEqual(one());
  }, 60000);
  it('never peek: hidden cards and dice to come make no difference to a choice', () => {
    let asked = 0;
    const honest = (side: Side, seed: number): Player => {
      const p = bot(side, seed, FAST), twin = bot(side, seed, FAST);
      let own = newGame(seed);
      return {
        decide(q, g) {
          const a = p.decide(q, g);
          if (q.why !== 'action') { twin.decide(q, g); return a; }
          own = structuredClone(g);
          disguise(own, side);
          const b = twin.decide(q, own) as Choice;
          expect(b).toEqual(a);
          asked++;
          return a;
        },
        heard(q, a) { p.heard?.(q, a); twin.heard?.(q, a); },
        begin(g, s, c) { p.begin?.(g, s, c); twin.begin?.(g, s, c); },
      };
    };
    match(newGame(31), [honest(FP, 1), honest(SH, 2)], 5);
    expect(asked).toBeGreaterThan(30);
  }, 60000);
  it('never peek at a Combat card lying face down', () => {
    // The defender's answer may depend on the back of the attacker's card, never on the card itself.
    let compared = 0;
    for (let seed = 41; seed < 49 && compared < 60; seed++) {
      const bots = [bot(FP, seed, FAST), bot(SH, seed, FAST)] as const;
      let log: { q: unknown; a: unknown }[] = [], start: [Game, Side, Choice] | null = null;
      const spy = (side: Side): Player => ({
        decide(q, g) {
          const a = bots[side].decide(q, g);
          const facing = q.why === 'combat_card' ? (q.about as { facing: number }).facing : -1;
          if (facing >= 0 && start && q.options.length > 1) {
            const k = log.map((x) => (x.q as { why?: string }).why).lastIndexOf('combat_card');
            const shown = (log[k]!.q as { options: number[] }).options.filter((c) => c >= 0 && pileOf(c) === facing && c !== log[k]!.a);
            if (shown.length) {
              const answers = [log[k]!.a, ...shown].map((theirs) => {
                const t = bot(side, 99, FAST);
                t.begin!(...start!);
                log.forEach((x, j) => t.heard!(x.q as never, j === k ? theirs : x.a));
                return t.decide(q, g);
              });
              expect(new Set(answers).size).toBe(1);
              compared += shown.length;
            }
          }
          return a;
        },
        heard(q, a) { bots[side].heard!(q, a); if (side === FP && !(q.type === 'pick' && q.why === 'action')) log.push({ q, a }); },
        begin(g, s, c) { bots[side].begin!(g, s, c); if (side === FP) { log = []; start = [structuredClone(g), s, c]; } },
      });
      match(newGame(seed), [spy(FP), spy(SH)], 14);
    }
    expect(compared).toBeGreaterThan(5);
  }, 60000);
});
