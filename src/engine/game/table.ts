// A game at the table: a person plays the Free Peoples on the real board, the app plays the Shadow.
//
// Everything that happens is a list of answers to the questions the rules ask. So a saved game is the
// position at the start of each turn plus the answers since, and undo is just leaving off the last ones.

import type { Act, Choice } from './actions';
import { chance, type Ask, type Pick } from './ask';
import { SKILLS, bot, type Player, type Skill } from './bot';
import { FP, SH } from './board';
import { pileOf } from './cardlist';
import { clone, newGame, type Game } from './state';
import { turn } from './turn';

export interface Entry {
  a: unknown;
  /** Given by the person, so undo stops here. */
  h?: 1;
  /** A card from the person's real hand, shown with this answer. */
  card?: number;
}
type Packed = Record<string, unknown>;
export interface TurnRecord { start: Packed; shown: number[]; log: Entry[] }
export interface Save { v: 1; seed: number; turns: TurnRecord[]; skill?: Skill }

export type Stop =
  /** The person must decide. */
  | { type: 'pick'; q: Pick }
  /** The person rolls real dice, or lets the app do it. */
  | { type: 'dice'; q: Extract<Ask, { type: 'dice' | 'action_dice' }> }
  /** The Shadow has finished an action: copy it to the board. */
  | { type: 'shadow'; act: Choice }
  | { type: 'over' };

/** Something worth telling, in the order it happened. */
export type News =
  | { n: 'turn'; turn: number }
  | { n: 'choice'; side: 0 | 1; choice: Choice }
  | { n: 'dice'; q: Extract<Ask, { type: 'dice' }>; dice: number[] }
  | { n: 'rolled'; side: 0 | 1; dice: string[] }
  | { n: 'tile'; tile: number }
  | { n: 'companion'; who: number }
  | { n: 'stolen' }
  | { n: 'pick'; q: Pick; a: unknown }
  /** Both Combat cards, turned up together (-1: none). */
  | { n: 'cards'; cards: [number, number] };

const LISTS = ['reg', 'eli', 'ldr', 'resR', 'resE', 'resL', 'deadR', 'deadE', 'deadL', 'ctrl', 'siege', 'pol', 'act', 'chr', 'tile'] as const;
export const packGame = (g: Game): Packed => ({ ...structuredClone(g), ...Object.fromEntries(LISTS.map((k) => [k, Array.from(g[k])])) });
/** Rebuild a position, or null if the save does not fit this version of the app. */
export function unpackGame(p: Packed): Game | null {
  const like = newGame(1) as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(like)) {
    const want = like[k], got = p?.[k];
    if (ArrayBuffer.isView(want)) {
      const w = want as Uint8Array;
      if (!Array.isArray(got) || got.length !== w.length || got.some((x) => !Number.isInteger(x))) return null;
      out[k] = (w.constructor as unknown as { from(l: number[]): unknown }).from(got as number[]);
    } else {
      if (typeof got !== typeof want || Array.isArray(got) !== Array.isArray(want)) return null;
      out[k] = structuredClone(got);
    }
  }
  return out as unknown as Game;
}

/**
 * The app cannot see the person's cards, only how many of each deck they hold. Inside the game that hand is
 * filled with stand-ins. When the person shows a real card, it trades places with a stand-in from the same deck.
 */
export function showCard(g: Game, shown: Set<number>, card: number): void {
  if (shown.has(card)) throw new Error('That card has already been played.');
  const hand = g.hands[FP];
  if (!hand.includes(card)) {
    const p = pileOf(card), i = hand.findIndex((c) => pileOf(c) === p);
    if (i < 0) throw new Error('You hold no card from that deck.');
    const stand = hand[i]!, pile = g.piles[FP][p], k = pile.indexOf(card);
    hand[i] = card;
    if (k >= 0) pile[k] = stand;
  }
}
/** The cards the person could be holding: not shown yet, from a deck they hold cards of. */
export function possibleCards(g: Game, shown: ReadonlySet<number>): number[] {
  const holds = [0, 1].map((p) => g.hands[FP].some((c) => pileOf(c) === p));
  return Array.from({ length: 48 }, (_, c) => c).filter((c) => !shown.has(c) && !g.table[FP].includes(c) && holds[pileOf(c)]);
}

export class Table {
  g!: Game;
  stop!: Stop;
  news: News[] = [];
  /** The position when the person last acted: the board on the table still looks like this. */
  before!: Game;
  shown = new Set<number>();
  private shadow!: Player;
  private rules!: ReturnType<typeof turn>;
  private now!: IteratorResult<Ask, void>;
  private turns: TurnRecord[];
  /** The Shadow action now being carried out. */
  private doing: Choice | null = null;
  /** The position when that action began, to say what it was for. */
  from: Game | null = null;
  private hidden = -1;

  constructor(readonly save: Save, private level?: Parameters<typeof bot>[2]) {
    this.turns = save.turns;
    if (!this.turns.length) this.turns.push({ start: packGame(newGame(save.seed)), shown: [], log: [] });
    this.restore();
  }
  static start(seed: number, skill: Skill): Table { return new Table({ v: 1, seed, turns: [], skill }); }

  /** Replay the last turn on record. */
  private restore(): void {
    const t = this.turns[this.turns.length - 1]!, g = unpackGame(t.start);
    if (!g) throw new Error('This saved game does not fit this version.');
    this.begin(g, t.shown);
    const log = t.log.splice(0);
    this.go(log);
  }
  private begin(g: Game, shown: Iterable<number>): void {
    this.g = g; this.before = clone(g); this.shown = new Set(shown); this.news = [{ n: 'turn', turn: g.turn + 1 }];
    this.shadow = bot(SH, g.seed ^ 0x2f6b, this.level ?? SKILLS[this.save.skill ?? 'hard']);
    this.doing = null; this.hidden = -1;
    this.rules = turn(g);
    this.now = this.rules.next();
  }
  private get log(): Entry[] { return this.turns[this.turns.length - 1]!.log; }

  /** Carry on until the person is needed. `replay`: answers already given. */
  private go(replay: Entry[] = []): void {
    for (;;) {
      const s = this.now, q = s.done ? null : s.value;
      // The Shadow's action is over as soon as the rules ask for the next one, or end the turn.
      if (this.doing && (!q || (q.type === 'pick' && q.why === 'action'))) {
        const e = replay.shift();
        if (!e) { this.stop = { type: 'shadow', act: this.doing }; return; }
        this.log.push(e); this.settled();
        this.doing = null;
        continue;
      }
      if (!q) {
        if (this.g.winner >= 0) { this.stop = { type: 'over' }; return; }
        this.turns.push({ start: packGame(this.g), shown: [...this.shown], log: [] });
        const kept = this.news;
        this.begin(this.g, this.shown);
        // Anything told after the last stop still has to be shown.
        this.news = [...kept, ...this.news];
        continue;
      }
      const mine = q.type === 'pick' ? q.side === FP : (q.type === 'action_dice' || (q.type === 'dice' && q.why !== 'tile')) && q.side === FP;
      // Roll even when the answer is known, so that a game goes on the same way after a reload.
      const luck = q.type === 'pick' ? null : chance(this.g, q);
      const e = replay.shift();
      if (!e && mine) { this.stop = q.type === 'pick' ? { type: 'pick', q } : { type: 'dice', q: q as Extract<Ask, { type: 'dice' | 'action_dice' }> }; this.luck = luck; return; }
      const entry: Entry = e ?? { a: q.type === 'pick' ? this.shadow.decide(q, this.g) : luck };
      this.take(q, entry);
    }
  }
  private luck: unknown = null;

  private settled(): void { this.before = clone(this.g); this.news = []; }
  private take(q: Ask, e: Entry): void {
    if (e.h) this.settled();
    if (e.card !== undefined) { showCard(this.g, this.shown, e.card); this.shown.add(e.card); }
    const a = e.a;
    this.tell(q, a);
    if (q.type === 'pick' && q.why === 'action') { this.shadow.begin!(this.g, q.side, a as Choice); this.doing = q.side === SH ? (a as Choice) : null; this.from = this.doing ? clone(this.g) : null; }
    this.shadow.heard!(q, a);
    this.log.push(e);
    this.now = this.rules.next(a);
  }
  private tell(q: Ask, a: unknown): void {
    const say = (n: News): void => { this.news.push(n); };
    if (q.type === 'dice') return say({ n: 'dice', q, dice: a as number[] });
    if (q.type === 'action_dice') return say({ n: 'rolled', side: q.side, dice: a as string[] });
    if (q.type === 'blind') return say(q.why === 'tile' ? { n: 'tile', tile: a as number } : q.why === 'companion' ? { n: 'companion', who: a as number } : { n: 'stolen' });
    if (q.why === 'action') return say({ n: 'choice', side: q.side, choice: a as Choice });
    if (q.why === 'combat_card') {
      // The first card stays face down until the second player has chosen.
      const { battle } = q.about as { battle: { attacker: 0 | 1 } };
      if (q.side === battle.attacker) { this.hidden = a as number; return; }
      const cards: [number, number] = q.side === FP ? [a as number, this.hidden] : [this.hidden, a as number];
      return say({ n: 'cards', cards });
    }
    say({ n: 'pick', q, a });
  }

  /** The person's answer. `card`: a real card shown with it. */
  answer(a: unknown, card?: number): void {
    const stop = this.stop;
    if (stop.type === 'over') return;
    if (stop.type === 'shadow') {
      this.log.push({ a: null, h: 1 });
      this.settled(); this.doing = null;
    } else this.take(stop.q, { a, h: 1, ...(card !== undefined ? { card } : {}) });
    this.go();
  }
  /** Let the app roll for the person. */
  rollForMe(): void { this.answer(this.luck); }

  get canUndo(): boolean { return this.turns.some((t) => t.log.some((e) => e.h)); }
  /** Take back the last thing the person did. */
  undo(): void {
    while (this.turns.length) {
      const log = this.log;
      let i = log.length - 1;
      while (i >= 0 && !log[i]!.h) i--;
      if (i >= 0) { log.length = i; break; }
      if (this.turns.length === 1) { log.length = 0; break; }
      this.turns.pop();
    }
    this.restore();
  }
}
export type { Act };

const KEY = 'wotr.game.v1';
export function loadGame(storage: Storage | undefined): Table | null {
  try {
    const x = JSON.parse(storage?.getItem(KEY) ?? 'null') as Save | null;
    return x && x.v === 1 && Array.isArray(x.turns) ? new Table(x) : null;
  } catch { return null; }
}
export function saveGame(t: Table | null, storage: Storage | undefined): void {
  try {
    if (!t) storage?.removeItem(KEY);
    // Older turns are only needed for undo, so a few are enough.
    else storage?.setItem(KEY, JSON.stringify({ ...t.save, turns: t.save.turns.slice(-4) }));
  } catch { /* full or private: the game goes on without saving */ }
}
