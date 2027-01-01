import { describe, expect, it } from 'vitest';
import { choiceProblem, type Choice } from './actions';
import { quick } from './bot';
import { FP, SH } from './board';
import { CARDS, pileOf } from './cardlist';
import { cardProblem } from './cards';
import { changes } from './describe';
import { newGame, random, type Game } from './state';
import { Table, openSave, possibleCards, trimmed, type Save } from './table';
import { check } from './testkit';

const FAST = { samples: 1, noise: 0 };
/** Someone at the table: rolls dice, plays cards the app did not know about, and now and then takes a move back. */
function person(t: Table, luck: Game, undos = 0): void {
  const any = <T,>(l: readonly T[]) => l[Math.floor(random(luck) * l.length)]!;
  const s = t.stop;
  if (undos && t.canUndo && random(luck) < undos) return t.undo();
  if (s.type === 'rival') return t.answer(null);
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
      expect([...kinds]).toEqual(expect.arrayContaining(['action', 'rival', 'dice', 'declare']));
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
      if (t.stop.type === 'rival' || t.stop.type === 'dice') {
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

describe('the history', () => {
  const played = (steps: number, seed = 12) => { const t = new Table({ v: 1, seed, turns: [] }, FAST), luck = structuredClone(t.g); for (let i = 0; i < steps && t.stop.type !== 'over'; i++) person(t, luck); return { t, luck }; };
  it('tells every action of both sides, in order, in words', () => {
    const { t } = played(220), h = t.history;
    expect(h.length).toBeGreaterThan(30);
    expect(h[0]!.title).toBe('The turn begins');
    expect(h.map((x) => x.turn)).toEqual([...h.map((x) => x.turn)].sort((a, b) => a - b));
    expect(new Set(h.map((x) => x.side))).toEqual(new Set([-1, 0, 1]));
    for (const x of h) expect(`${x.title}${x.lines.join('')}${JSON.stringify(x.items)}`).not.toMatch(/undefined|NaN|\[object/);
  });
  it('goes back with undo, and is the same after a reload', () => {
    const { t, luck } = played(60);
    const before = structuredClone(t.history);
    person(t, luck); t.undo();
    expect(t.history).toEqual(before);
    expect(new Table(json(t), FAST).history).toEqual(before);
  });
  it('has the newest action too, at every moment and after every undo', () => {
    const t = new Table({ v: 1, seed: 21, turns: [] }, FAST), luck = structuredClone(t.g);
    for (let i = 0; i < 260 && t.stop.type !== 'over'; i++) {
      person(t, luck, 0.15);
      const now = t.save.turns.length - 1, kept = t.save.turns.slice(0, now).reduce((n, x) => n + x.story!.length, 0);
      const acted = t.save.turns[now]!.log.filter((e) => e.a !== null && typeof e.a === 'object' && 'do' in e.a).length;
      const told = t.history.slice(kept).filter((x) => x.side >= 0);
      expect(told.length).toBe(acted);
      if (t.stop.type === 'rival') expect(told.at(-1)!.side).toBe(t.them);
    }
  }, 30000);
  it('can say beforehand what an undo takes back', () => {
    const t = new Table({ v: 1, seed: 8, turns: [], me: FP }, FAST), luck = newGame(3), said = new Set<string>();
    let followed = 0;
    expect(t.lastStep()).toBeNull();
    for (let i = 0; i < 120 && t.stop.type !== 'over'; i++) {
      const s = t.stop;
      person(t, luck);
      const step = t.lastStep()!;
      if (s.type === 'rival') expect(step.mine).toBe('Going on after the Shadow’s move');
      if (s.type === 'dice') expect(step.mine).toMatch(/^Your (Action dice|dice roll): /);
      if (step.since.length) followed++;
      said.add(step.mine);
    }
    expect(said.size).toBeGreaterThan(5); expect(followed).toBeGreaterThan(5);
  });
  it('says what to put back on the board after one undo or several', () => {
    const t = new Table({ v: 1, seed: 33, turns: [] }, FAST), luck = structuredClone(t.g);
    for (let i = 0; i < 90; i++) person(t, luck);
    for (let round = 0; round < 25 && t.stop.type !== 'over'; round++) {
      const board = structuredClone(t.g), times = 1 + (round % 3);
      for (let k = 0; k < times; k++) t.undo();
      // The list runs from the board as it stands to the board as it should be, whatever was taken back.
      expect(t.before).toEqual(board);
      const again = new Table(json(t), FAST);
      expect(again.before).toEqual(board); expect(again.save.back).toEqual(t.save.back);
      for (const x of changes(t.before, t.g, FP)) expect(JSON.stringify(x)).not.toMatch(/undefined|NaN/);
      person(t, luck);
      expect(t.save.back).toBeUndefined();
      for (let k = 0; k < 7; k++) person(t, luck);
    }
  }, 30000);
  it('tells two steps of the same nation apart', () => {
    const t = new Table({ v: 1, seed: 5, turns: [] }, FAST), said = new Set<string>();
    for (let i = 0; i < 60; i++) {
      if (t.stop.type === 'rival') t.answer(null);
      else if (t.stop.type === 'dice') t.answer(t.stop.q.type === 'action_dice' ? Array(t.stop.q.count).fill('muster') : Array(t.stop.q.count).fill(1));
      else if (t.stop.type === 'pick') { const o = t.stop.q.options as Choice[]; t.answer(o.find((c) => c?.do === 'die' && c.act.a === 'diplomacy' && c.act.nation === 0) ?? o[0]); }
    }
    for (const x of t.history) if (x.side === FP && x.title.startsWith('Dwarves')) said.add(x.lines.join());
    expect([...said].slice(0, 2)).toEqual(['From the top box to the second box.', 'From the second box to the third box.']);
  });
  it('keeps old turns readable after they are too old to take back', () => {
    const { t } = played(420), all = structuredClone(t.history), s = JSON.parse(JSON.stringify(trimmed(t))) as Save;
    expect(t.save.turns.length).toBeGreaterThan(4);
    expect(s.turns.length).toBe(4);
    const again = openSave(s)!;
    expect(again.history).toEqual(all);
    expect(again.g).toEqual(t.g);
    expect(JSON.stringify(s).length).toBeLessThan(600_000);
    expect(openSave({ v: 1, turns: [{ start: {}, log: [], shown: [] }] })).toBeNull();
    expect(openSave('nonsense')).toBeNull();
    // A turn that no longer makes sense is played again from its start; the game is not lost.
    const odd = JSON.parse(JSON.stringify(trimmed(t))) as Save, last = odd.turns[odd.turns.length - 1]!;
    last.log = [{ a: { do: 'die', die: 'army', act: { a: 'attack', from: 0, to: 99, army: {} } }, h: 1 }];
    const saved = openSave(odd)!;
    expect(saved.g.turn).toBeGreaterThanOrEqual(again.g.turn - 1);
    expect(saved.canUndo).toBe(true);
  });
});

it('suggests legal moves without touching the game or naming cards it cannot know', () => {
  const t = new Table({ v: 1, seed: 14, turns: [] }, FAST), luck = structuredClone(t.g);
  let asked = 0;
  for (let i = 0; i < 120 && t.stop.type !== 'over'; i++) {
    const was = JSON.stringify(json(t)), g = structuredClone(t.g), h = t.hint();
    expect(JSON.stringify(json(t))).toBe(was);
    expect(t.g).toEqual(g);
    if (h && t.stop.type === 'pick') {
      asked++;
      if (t.stop.q.why === 'action') expect(choiceProblem(t.g, FP, h.answer as Choice)).toBeNull(); else expect(t.stop.q.options).toContainEqual(h.answer);
      if (t.stop.q.why === 'action') expect((h.answer as Choice).do === 'die' && (h.answer as { act: { a: string } }).act.a === 'card').toBe(false);
      t.answer(h.answer);
    } else person(t, luck);
  }
  expect(asked).toBeGreaterThan(20);
}, 60000);

describe('a person playing the Shadow', () => {
  const SH = 1;
  /** Someone at the table with the red cards. */
  const dark = (t: Table, luck: Game): void => {
    const any = <T,>(l: readonly T[]) => l[Math.floor(random(luck) * l.length)]!, s = t.stop;
    if (s.type === 'rival') return t.answer(null);
    if (s.type === 'dice') { expect(s.q.side).toBe(SH); return t.rollForMe(); }
    if (s.type !== 'pick') return;
    const q = s.q;
    expect(q.side).toBe(SH);
    if (q.why === 'action') {
      const cards = possibleCards(t.g, t.shown, SH).filter((c) => !cardProblem(t.g, SH, c));
      if (cards.length && t.g.dice[SH].includes('event') && random(luck) < 0.8) { const card = any(cards); return t.answer({ do: 'die', die: 'event', act: { a: 'card', card } }, card); }
      const bold = (q.options as Choice[]).filter((c) => c.do === 'die' && ['attack', 'minion', 'minions', 'diplomacy', 'march'].includes(c.act.a));
      return t.answer(bold.length && random(luck) < 0.8 ? any(bold) : any(q.options));
    }
    if (q.why === 'combat_card') {
      const real = possibleCards(t.g, t.shown, SH).filter((c) => (q.options as number[]).includes(c));
      if (real.length && random(luck) < 0.5) { const c = any(real); return t.answer(c, c); }
      return t.answer(-1);
    }
    t.answer(random(luck) < 0.5 ? quick(q, t.g) : any(q.options));
  };
  it('meets each of the three opponents, in legal games told in words', () => {
    const styles = new Set<string>();
    for (const seed of [8, 16, 24, 32]) {
      const t = new Table({ v: 1, seed, turns: [], me: SH }, FAST), luck = structuredClone(t.g);
      styles.add(t.style.name);
      for (let i = 0; i < 500 && t.stop.type !== 'over' && t.g.turn < 12; i++) { if (t.stop.type === 'pick' && t.stop.q.why === 'action') check(t.g); dark(t, luck); }
      expect(t.g.turn).toBeGreaterThan(3);
      for (const x of t.history) expect(`${x.title}${x.lines.join('')}${x.why ?? ''}${JSON.stringify(x.items)}`).not.toMatch(/undefined|NaN|\[object/);
      expect(JSON.stringify(t.history)).not.toContain('The Shadow presses on');
    }
    expect(styles.size).toBe(3);
  }, 60000);
  it('is saved, taken back and advised like the other side', () => {
    const t = new Table({ v: 1, seed: 8, turns: [], me: SH }, FAST), luck = structuredClone(t.g);
    for (let i = 0; i < 90 && t.stop.type !== 'over'; i++) {
      dark(t, luck);
      if (i % 9) continue;
      const again = new Table(json(t), FAST);
      expect(again.g).toEqual(t.g); expect(again.stop).toEqual(t.stop); expect(again.history).toEqual(t.history);
      const h = t.hint();
      if (h && t.stop.type === 'pick' && t.stop.q.why === 'action') expect(choiceProblem(t.g, SH, h.answer as Choice)).toBeNull();
    }
    const before = structuredClone(t.g); dark(t, luck); t.undo();
    expect(t.g).toEqual(before);
  }, 60000);
  it('never lets the app see the red cards: a real card appears only when shown', () => {
    const t = new Table({ v: 1, seed: 8, turns: [], me: SH }, FAST), luck = structuredClone(t.g);
    while (!(t.stop.type === 'pick' && t.stop.q.why === 'action')) dark(t, luck);
    const real = 11; // Morgul Wound, wherever the app had put it
    t.g.dice[SH] = ['event', 'event']; t.g.hidden = false;
    t.answer({ do: 'die', die: 'event', act: { a: 'card', card: real } }, real);
    expect(t.shown.has(real)).toBe(true);
    expect(possibleCards(t.g, t.shown, SH)).not.toContain(real);
  });
});

describe('the person’s own cards', () => {
  const pass = (t: Table): void => {
    const s = t.stop;
    if (s.type === 'rival') return t.answer(null);
    if (s.type === 'dice') return t.rollForMe();
    if (s.type !== 'pick') return;
    if (s.q.why === 'action') return t.answer((s.q.options as Choice[]).find((c) => c.do === 'die' && c.act.a === 'skip') ?? s.q.options[0]);
    t.answer(s.q.why === 'combat_card' || s.q.why === 'next_card' ? -1 : quick(s.q, t.g));
  };
  const until = (t: Table, stop: () => boolean) => { for (let i = 0; i < 200 && !stop(); i++) pass(t); };
  const mine = (t: Table) => t.stop.type === 'pick' && t.stop.q.why === 'action';
  const ELROND = CARDS[FP].findIndex((c) => c.name === 'Wisdom of Elrond'), CLOAKS = CARDS[FP].findIndex((c) => c.name === 'Elven Cloaks'), ARROW = CARDS[FP].findIndex((c) => c.name === 'The Red Arrow');

  it('are asked about once, and remembered after a reload, an undo and a new turn', () => {
    const t = new Table({ v: 1, seed: 8, turns: [], me: FP }, FAST);
    expect(t.unknown).toEqual([1, 1]); expect(t.unasked).toEqual([1, 1]);
    t.tell([CLOAKS]);
    expect(t.unasked).toEqual([0, 1]);
    t.skipCards();
    expect(t.unasked).toEqual([0, 0]);
    expect(new Table(json(t), FAST).known).toEqual([CLOAKS]);
    until(t, () => mine(t));
    t.tell([CLOAKS, ELROND]);
    expect(t.g.hands[FP].slice().sort()).toEqual([CLOAKS, ELROND].sort());
    expect(new Table(json(t), FAST).known).toEqual([CLOAKS, ELROND]);
    pass(t);
    t.undo();
    expect(t.known.slice().sort()).toEqual([CLOAKS, ELROND].sort());
    const turnNow = t.g.turn;
    until(t, () => t.g.turn > turnNow);
    expect(t.known.slice().sort()).toEqual([CLOAKS, ELROND].sort());
    // Two new cards, so it asks again.
    expect(t.unasked).toEqual([1, 1]);
    const again = new Table(json(t), FAST);
    expect(again.known).toEqual(t.known); expect(again.unasked).toEqual([1, 1]);
    expect(() => t.tell([0, 1, 2])).toThrow();
  });
  it('are forgotten once played, and come back with an undo', () => {
    const t = new Table({ v: 1, seed: 8, turns: [], me: FP }, FAST);
    until(t, () => mine(t));
    t.tell([CLOAKS, ELROND]);
    t.g.dice[FP] = ['event', 'event'];
    t.answer({ do: 'die', die: 'event', act: { a: 'card', card: CLOAKS } }, CLOAKS);
    expect(t.known).toEqual([ELROND]);
    expect(t.possible()).not.toContain(CLOAKS);
    t.undo();
    expect(t.known.slice().sort()).toEqual([CLOAKS, ELROND].sort());
    expect(t.possible().slice().sort()).toEqual([CLOAKS, ELROND].sort());
  });
  it('can be put right: another card takes the place of one told wrongly', () => {
    const t = new Table({ v: 1, seed: 8, turns: [], me: FP }, FAST);
    until(t, () => mine(t));
    t.tell([CLOAKS, ELROND]);
    t.tell([CLOAKS, ARROW]);
    expect(t.known).toEqual([CLOAKS, ARROW]);
    t.tell([CLOAKS]);
    expect(t.unknown).toEqual([0, 1]);
    expect(t.possible().filter((c) => pileOf(c) === 0)).toEqual([CLOAKS]);
    expect(t.possible().filter((c) => pileOf(c) === 1)).toHaveLength(24);
  });
  it('can be counted differently: one more of a deck, one less of the other, without drawing anything', () => {
    const held = (t: Table) => [0, 1].map((p) => t.g.hands[FP].filter((c) => pileOf(c) === p).length);
    const t = new Table({ v: 1, seed: 8, turns: [], me: FP }, FAST);
    until(t, () => mine(t));
    t.tell([CLOAKS]);
    expect(held(t)).toEqual([1, 1]);
    // The only Character card is a known one, so there is no other to take away.
    expect(t.canRecount(0, -1)).toBe(false);
    t.recount(0, 1); t.recount(1, -1);
    expect(held(t)).toEqual([2, 0]); expect(t.unknown).toEqual([1, 0]);
    expect(t.known).toEqual([CLOAKS]);
    expect(changes(t.before, t.g, FP)).toEqual([]);
    t.tell([CLOAKS, 5]);
    const back = new Table(json(t), FAST);
    expect(held(back)).toEqual([2, 0]); expect(back.known).toEqual([CLOAKS, 5]);
    expect(back.g).toEqual(t.g);
    const draws = JSON.stringify(t.history).match(/Draw 1/g)?.length;
    pass(t);
    expect(new Table(json(t), FAST).g).toEqual(t.g);
    expect(JSON.stringify(t.history).match(/Draw 1/g)?.length).toBe(draws);
    t.undo();
    expect(held(t)).toEqual([2, 0]); expect(t.known.slice().sort()).toEqual([CLOAKS, 5].sort());
    expect(new Table(json(t), FAST).g).toEqual(t.g);
    const now = t.g.turn;
    until(t, () => t.g.turn > now);
    expect(held(t)).toEqual([3, 1]);
  });
  it('can be changed again and again, and still come back the same from a save', () => {
    for (const [me, seed] of [[FP, 51], [SH, 52]] as const) {
      const t = new Table({ v: 1, seed, turns: [], me }, FAST), luck = newGame(seed);
      const dice = (n: number) => Math.floor(random(luck) * n);
      for (let i = 0; i < 160 && t.stop.type !== 'over'; i++) {
        for (let k = dice(3); k > 0; k--) {
          const p = dice(2) as 0 | 1;
          if (dice(3) === 0) t.recount(p, dice(2) ? 1 : -1);
          else if (dice(3) === 0 && t.known.length) t.tell(t.known.slice(1));
          else if (t.unknown[p] > 0) t.tell([...t.known, t.possible().filter((c) => pileOf(c) === p && !t.known.includes(c))[dice(5)]!].filter((c) => c !== undefined));
        }
        if (dice(8) === 0 && t.canUndo) t.undo();
        if (i % 4 === 0) { const b = new Table(json(t), FAST); expect(b.g).toEqual(t.g); expect(b.known).toEqual(t.known); expect(b.stop.type).toBe(t.stop.type); }
        expect(t.known.every((c) => t.g.hands[me].includes(c))).toBe(true);
        expect(new Set([...t.g.hands[me], ...t.g.piles[me][0], ...t.g.piles[me][1]]).size).toBe(t.g.hands[me].length + t.g.piles[me][0].length + t.g.piles[me][1].length);
        pass(t);
      }
    }
  }, 60000);
  it('are used for suggestions only when told', () => {
    const t = new Table({ v: 1, seed: 8, turns: [], me: FP }, FAST);
    let played = 0;
    for (let i = 0; i < 150 && played < 2 && t.stop.type !== 'over'; i++) {
      if (!mine(t)) { pass(t); continue; }
      t.tell([]);
      expect(t.hint()!.card).toBeUndefined();
      t.tell(t.g.hands[FP]);
      const h = t.hint()!, held = t.known.length;
      if (h.card !== undefined) { played++; expect(t.known).toContain(h.card); }
      t.answer(h.answer, h.card);
      if (h.card !== undefined) { expect(t.known).not.toContain(h.card); expect(t.known.length).toBeGreaterThanOrEqual(held - 1); }
    }
    expect(played).toBe(2);
  });
  it('stay hidden from the app’s own player: it plays the same whether you tell or not', () => {
    for (const seed of [3, 4, 5]) {
      const play = (tell: boolean) => {
        const t = new Table({ v: 1, seed, turns: [], me: FP }, { samples: 2, noise: 0 }), acts: string[] = [];
        for (let i = 0; i < 90 && t.stop.type !== 'over' && t.g.turn < 3; i++) {
          if (tell && t.unknown[0] + t.unknown[1] > 0) {
            const all = t.possible(), list = [...t.known];
            for (const p of [0, 1] as const) list.push(...all.filter((c) => pileOf(c) === p && !list.includes(c)).slice(-t.unknown[p] || 99));
            t.tell(list);
          }
          if (t.stop.type === 'rival') acts.push(JSON.stringify(t.stop.act));
          pass(t);
        }
        return acts;
      };
      const quiet = play(false);
      expect(quiet.length).toBeGreaterThan(5);
      expect(play(true)).toEqual(quiet);
    }
  }, 60000);
  it('always have a reason when they cannot be played', () => {
    let seen = 0;
    const luck = newGame(77);
    for (const [me, seed] of [[FP, 31], [SH, 32]] as const) {
      const t = new Table({ v: 1, seed, turns: [], me }, FAST);
      for (let i = 0; i < 400 && t.stop.type !== 'over'; i++) {
        for (const side of [FP, SH] as const) for (let c = 0; c < 48; c++) {
          const why = cardProblem(t.g, side, c);
          if (why === null) continue;
          seen++;
          expect(why, CARDS[side][c]!.name).toMatch(/^[A-Z].*\.$/);
        }
        if (me === FP) person(t, luck); else pass(t);
      }
    }
    expect(seen).toBeGreaterThan(1000);
  }, 60000);
});

describe('the hits of a battle', () => {
  it('are added up in words, and always match what the armies lose', () => {
    let rounds = 0, cards = 0;
    const luck = newGame(5);
    for (const [seed, me] of [[61, FP], [62, FP], [63, SH], [64, SH]] as const) {
      const t = new Table({ v: 1, seed, turns: [], me }, FAST);
      for (let i = 0; i < 260 && t.stop.type !== 'over'; i++) {
        const s = t.stop;
        // The losses asked for have to be the total that was told.
        if (s.type === 'pick' && s.q.why === 'casualty') {
          const tally = t.news.findLast((n) => n.n === 'tally' && n.t.side !== me), about = s.q.about as { hits?: number };
          const first = t.news.findLastIndex((n) => n.n === 'pick' && n.q.why === 'casualty') < (tally ? t.news.indexOf(tally) : -1);
          if (tally?.n === 'tally' && first && about.hits !== undefined) { rounds++; expect(tally.t.sum.reduce((k, x) => k + x.n, 0)).toBeGreaterThanOrEqual(about.hits); }
        }
        for (const n of t.news) if (n.n === 'tally') {
          if (n.t.sum.some((x) => x.from !== 'roll' && x.from !== 'reroll')) cards++;
          const roll = t.news.find((m) => m.n === 'dice' && m.q.why === 'battle' && m.q.side === n.t.side && m.target === n.t.target);
          if (n.t.part === 'round' && roll?.n === 'dice' && t.news.filter((m) => m.n === 'tally').length === 2) expect(roll.dice.filter((d) => d >= n.t.target).length).toBe(n.t.sum.find((x) => x.from === 'roll')?.n ?? 0);
        }
        if (me === FP && !(s.type === 'pick' && s.q.why === 'action')) person(t, luck);
        else if (s.type === 'pick') {
          const o = s.q.options as Choice[], fight = s.q.why === 'action' ? o.find((c) => c.do === 'die' && c.act.a === 'attack') ?? o.find((c) => c.do === 'die' && c.act.a === 'march') : undefined;
          t.answer(fight ?? (s.q.why === 'combat_card' || s.q.why === 'next_card' ? -1 : quick(s.q, t.g)));
        } else if (s.type === 'dice') t.rollForMe(); else t.answer(null);
      }
    }
    expect(rounds).toBeGreaterThan(3); expect(cards).toBeGreaterThan(0);
  }, 60000);
});
