import { describe, expect, it } from 'vitest';
import type { Choice } from './actions';
import { take, type Act } from './actions';
import { chance } from './ask';
import { bot, match, quick, randomPlayer, type Player } from './bot';
import { FP, ISENGARD, ROHAN, SH, at, other, type Side } from './board';
import { CARDS, pileOf } from './cardlist';
import { armyAt, newGame, shuffle, type Game } from './state';
import { bare, check, put, war } from './testkit';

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
  it('guess at a face-down Combat card from its deck alone, whatever is really in the other hand', () => {
    const g = bare();
    war(g, ROHAN, ISENGARD);
    put(g, ROHAN, 'edoras', 3, 1, 1); put(g, ISENGARD, 'westemnet', 3, 1);
    const c: Choice = { do: 'die', die: 'army', act: attack_(g) };
    const answers = [[0, 1, 2], [20, 21, 22], [9, 11, 17]].map((others) => {
      const h = structuredClone(g); h.dice[FP] = ['army'];
      const played = 24 + CARDS[FP].slice(24).findIndex((x) => x.combat === 'Charge');
      const rest = Array.from({ length: 48 }, (_, k) => k).filter((k) => k !== played);
      // Same number of cards of each deck, but different ones.
      const strategy = rest.filter((k) => k >= 24).slice(others[0]!, others[0]! + 2);
      h.hands[FP] = [played, ...others, ...strategy];
      h.piles[FP] = [rest.filter((k) => k < 24 && !others.includes(k)), rest.filter((k) => k >= 24 && !strategy.includes(k))];
      h.hands[SH] = [0, 1, 20, 24, 30, 40]; h.piles[SH] = h.piles[SH].map((l) => l.filter((k) => !h.hands[SH].includes(k))) as Game['piles'][1];
      const p = bot(SH, 9, FAST), rules = take(h, FP, c), out: unknown[] = [];
      p.begin!(h, FP, c);
      for (let s = rules.next(); !s.done && out.length < 1;) {
        const q = s.value;
        const a = q.type !== 'pick' ? chance(h, q) : q.why === 'combat_card' ? (q.side === FP ? played : p.decide(q, h)) : quick(q, h);
        if (q.type === 'pick' && q.why === 'combat_card' && q.side === SH) { expect((q.about as { facing: number }).facing).toBe(1); out.push(a); }
        p.heard!(q, a); s = rules.next(a);
      }
      return out;
    });
    expect(answers[0]).toHaveLength(1);
    expect(answers[1]).toEqual(answers[0]); expect(answers[2]).toEqual(answers[0]);
  });
});
/** The whole army of Edoras attacks Westemnet. */
const attack_ = (g: Game): Act => ({ a: 'attack', from: at('edoras'), to: at('westemnet'), army: armyAt(g, FP, at('edoras')) });
