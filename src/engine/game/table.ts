// A game at the table: a person plays one side on the real board, the app plays the other.
//
// Everything that happens is a list of answers to the questions the rules ask. So a saved game is the
// position at the start of each turn plus the answers since, and undo is just leaving off the last ones.

import type { Act, Choice } from './actions';
import { chance, type Ask, type Pick } from './ask';
import { SKILLS, STYLES, bot, preview, type Player, type Skill } from './bot';
import { FP, SH, other, type Side } from './board';
import { changes, describeChoice, items, reason, stepText, type Change, type Item } from './describe';
import { pileOf } from './cardlist';
import { clone, newGame, type Game } from './state';
import { turn } from './turn';

export interface Entry {
  a: unknown;
  /** Given by the person, so undo stops here. */
  h?: 1;
  /** Cards from the person's real hand, shown with this answer. */
  card?: number | number[];
}
type Packed = Record<string, unknown>;
/** One thing that happened, for the history: ready to read, without the game that made it. */
export interface Story {
  turn: number;
  /** Who acted, or -1 for what happens between the actions. */
  side: 0 | 1 | -1;
  title: string; lines: string[]; why?: string;
  /** Dice, cards and choices along the way, and what changed on the board. */
  items: Item[]; changes: Change[];
  regions: number[]; arrows: [number, number][];
}
export interface TurnRecord { start: Packed; shown: number[]; log: Entry[]; story?: Story[] }
export interface Save {
  v: 1; seed: number; turns: TurnRecord[]; skill?: Skill;
  /** The side the person plays. Older games do not say: the Free Peoples. */
  me?: Side;
  /** After an undo: how the real board still stands, and the cards to take back in hand. */
  back?: { game: Packed; cards: number[] };
  /** The history of turns too old to be taken back. */
  past?: Story[];
}
/** What the app would do in the person's place. */
export interface Hint { answer: unknown; why: string | null }

export type Stop =
  /** The person must decide. */
  | { type: 'pick'; q: Pick }
  /** The person rolls real dice, or lets the app do it. */
  | { type: 'dice'; q: Extract<Ask, { type: 'dice' | 'action_dice' }> }
  /** The app has finished an action: copy it to the board. */
  | { type: 'rival'; act: Choice }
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
export function showCard(g: Game, me: Side, shown: Set<number>, card: number, keep: readonly number[] = []): void {
  if (shown.has(card)) throw new Error('That card has already been played.');
  const hand = g.hands[me];
  if (!hand.includes(card)) {
    const p = pileOf(card), i = hand.findIndex((c) => pileOf(c) === p && !keep.includes(c));
    if (i < 0) throw new Error('You hold no card from that deck.');
    const stand = hand[i]!, pile = g.piles[me][p], k = pile.indexOf(card);
    hand[i] = card;
    if (k >= 0) pile[k] = stand;
  }
}
/** The cards the person could be holding: not shown yet, from a deck they hold cards of. */
export function possibleCards(g: Game, shown: ReadonlySet<number>, me: Side = FP): number[] {
  const holds = [0, 1].map((p) => g.hands[me].some((c) => pileOf(c) === p));
  return Array.from({ length: 48 }, (_, c) => c).filter((c) => !shown.has(c) && !g.table[me].includes(c) && holds[pileOf(c)]);
}

export class Table {
  g!: Game;
  stop!: Stop;
  news: News[] = [];
  /** The position when the person last acted: the board on the table still looks like this. */
  before!: Game;
  shown = new Set<number>();
  /** The app's own player. */
  private rival!: Player;
  private rules!: ReturnType<typeof turn>;
  private now!: IteratorResult<Ask, void>;
  private turns: TurnRecord[];
  /** The app's action now being carried out. */
  private doing: Choice | null = null;
  /** The position when that action began, to say what it was for. */
  from: Game | null = null;
  private hidden = -1;
  /** Cards shown with the last answer: a price asked next is paid with them. */
  private paid: number[] = [];
  /** Plays along unseen, to suggest a move when asked. */
  private adviser!: Player;
  /** What is being written down for the history: since when, by whom, and what was told. */
  private page!: { side: 0 | 1 | -1; choice: Choice | null; from: Game; news: News[] };

  readonly me: Side;
  readonly them: Side;

  constructor(readonly save: Save, private level?: Parameters<typeof bot>[2]) {
    this.turns = save.turns;
    this.me = save.me === SH ? SH : FP; this.them = other(this.me);
    if (!this.turns.length) this.turns.push({ start: packGame(newGame(save.seed)), shown: [], log: [] });
    const back = save.back, game = back && unpackGame(back.game);
    this.restore();
    if (back && game) { this.before = game; save.back = back; }
  }
  static start(seed: number, skill: Skill, me: Side = FP): Table { return new Table({ v: 1, seed, turns: [], skill, me }); }
  /** How the app plays the Free Peoples in this game. */
  get style(): (typeof STYLES)[number] { return STYLES[(this.save.seed >>> 3) % STYLES.length]!; }

  /** Replay the last turn on record. */
  private restore(): void {
    const t = this.turns[this.turns.length - 1]!, g = unpackGame(t.start);
    if (!g) throw new Error('This saved game does not fit this version.');
    this.begin(g, t.shown);
    const log = t.log.splice(0);
    t.story = [];
    this.go(log);
  }
  /** Everything that has happened, oldest first, with the action still on the table at the end. */
  get history(): Story[] {
    const open = this.written();
    return [...(this.save.past ?? []), ...this.turns.flatMap((t) => t.story ?? []), ...(open ? [open] : [])];
  }
  /** The page being written, as it reads so far. Null while it is empty. */
  private written(): Story | null {
    const { side, choice, from, news } = this.page, begun = !!this.turns[this.turns.length - 1]!.story?.length;
    const told = choice && describeChoice(side as 0 | 1, choice), done = changes(from, this.g, this.me), heard = items(news.filter((n) => n.n !== 'turn'), this.me);
    if (!told && !done.length && !heard.length) return null;
    const why = side === this.them ? reason(from, this.g, this.them, this.me) : null;
    // Two steps of one nation would read the same, so say which step it was.
    const step = choice?.do === 'die' && choice.act.a === 'diplomacy' ? done.find((c) => c.c === 'say' && c.track) : undefined;
    const lines = step?.c === 'say' && step.track ? [stepText(step.track)] : told?.lines ?? [];
    return {
      turn: this.g.turn, side, title: told?.title ?? (begun ? 'The turn ends' : 'The turn begins'), lines, ...(why ? { why } : {}),
      items: heard, changes: done, regions: told ? [...new Set([...told.from, ...told.to])] : [], arrows: told?.arrows ?? [],
    };
  }
  /** Finish the page being written, and start the next. */
  private turnPage(side: 0 | 1 | -1, choice: Choice | null): void {
    const done = this.written();
    if (done) (this.turns[this.turns.length - 1]!.story ??= []).push(done);
    this.page = { side, choice, from: clone(this.g), news: [] };
  }
  private begin(g: Game, shown: Iterable<number>): void {
    this.g = g; this.before = clone(g); this.shown = new Set(shown); this.news = [{ n: 'turn', turn: g.turn + 1 }];
    this.rival = bot(this.them, g.seed ^ 0x2f6b, this.level ?? SKILLS[this.save.skill ?? 'hard'], this.them === FP ? this.style.mind : undefined);
    this.adviser = bot(this.me, g.seed ^ 0x51c3, { samples: 4, noise: 0 });
    this.page = { side: -1, choice: null, from: clone(g), news: [] };
    this.doing = null; this.hidden = -1;
    this.rules = turn(g);
    this.now = this.rules.next();
  }
  private get log(): Entry[] { return this.turns[this.turns.length - 1]!.log; }

  /** Carry on until the person is needed. `replay`: answers already given. */
  private go(replay: Entry[] = []): void {
    for (;;) {
      const s = this.now, q = s.done ? null : s.value;
      // The app's action is over as soon as the rules ask for the next one, or end the turn.
      if (this.doing && (!q || (q.type === 'pick' && q.why === 'action'))) {
        const e = replay.shift();
        if (!e) { this.stop = { type: 'rival', act: this.doing }; return; }
        this.log.push(e); this.settled();
        this.doing = null;
        continue;
      }
      if (!q) {
        // Once only: an ended game may be looked at again.
        if (this.page.choice || this.page.news.length || changes(this.page.from, this.g, this.me).length) this.turnPage(-1, null);
        if (this.g.winner >= 0) { this.stop = { type: 'over' }; return; }
        this.turns.push({ start: packGame(this.g), shown: [...this.shown], log: [], story: [] });
        const kept = this.news;
        this.begin(this.g, this.shown);
        // Anything told after the last stop still has to be shown.
        this.news = [...kept, ...this.news];
        continue;
      }
      const mine = q.type === 'pick' ? q.side === this.me : (q.type === 'action_dice' || (q.type === 'dice' && q.why !== 'tile')) && q.side === this.me;
      // Roll even when the answer is known, so that a game goes on the same way after a reload.
      const luck = q.type === 'pick' ? null : chance(this.g, q);
      const e = replay.shift();
      const price = q.type === 'pick' && q.why === 'lose_card' && mine ? q.options.find((c) => this.paid.includes(c as number)) : undefined;
      if (!e && price !== undefined) { this.take(q, { a: price }); continue; }
      if (!e && mine) { this.stop = q.type === 'pick' ? { type: 'pick', q } : { type: 'dice', q: q as Extract<Ask, { type: 'dice' | 'action_dice' }> }; this.luck = luck; return; }
      const entry: Entry = e ?? { a: q.type === 'pick' ? this.rival.decide(q, this.g) : luck };
      this.take(q, entry);
    }
  }
  private luck: unknown = null;

  private settled(): void { this.before = clone(this.g); this.news = []; delete this.save.back; }
  private take(q: Ask, e: Entry): void {
    if (e.h) this.settled();
    if (e.card !== undefined) { const cards = [e.card].flat(); for (const c of cards) { showCard(this.g, this.me, this.shown, c, cards); this.shown.add(c); } this.paid = cards; }
    const a = e.a;
    if (q.type === 'pick' && q.why === 'action') this.turnPage(q.side, a as Choice);
    this.tell(q, a);
    if (q.type === 'pick' && q.why === 'action') { this.rival.begin!(this.g, q.side, a as Choice); this.adviser.begin!(this.g, q.side, a as Choice); this.doing = q.side === this.them ? (a as Choice) : null; this.from = this.doing ? clone(this.g) : null; }
    this.rival.heard!(q, a); this.adviser.heard!(q, a);
    this.log.push(e);
    this.now = this.rules.next(a);
  }
  private tell(q: Ask, a: unknown): void {
    const say = (n: News): void => { this.news.push(n); this.page.news.push(n); };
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
  answer(a: unknown, card?: number | number[]): void {
    const stop = this.stop;
    if (stop.type === 'over') return;
    if (stop.type === 'rival') {
      this.log.push({ a: null, h: 1 });
      this.settled(); this.doing = null;
    } else this.take(stop.q, { a, h: 1, ...(card !== undefined ? { card } : {}) });
    this.go();
  }
  /** What the app would do here. It does not know the person's cards, so it leaves those out. */
  hint(): Hint | null {
    const s = this.stop;
    if (s.type !== 'pick' || s.q.why === 'combat_card' || s.q.why === 'next_card' || s.q.why === 'discard') return null;
    const g = clone(this.g), q = s.q;
    if (q.why !== 'action') return { answer: this.adviser.decide(q, g), why: null };
    const options = (q.options as Choice[]).filter((c) => c.do !== 'die' || c.act.a !== 'card');
    const answer = this.adviser.decide({ ...q, options }, g) as Choice;
    return { answer, why: answer.do === 'die' && answer.act.a !== 'skip' ? reason(g, preview(g, this.me, answer, 7), this.me, this.me) : null };
  }
  /** Let the app roll for the person. */
  rollForMe(): void { this.answer(this.luck); }

  get canUndo(): boolean { return this.turns.some((t) => t.log.some((e) => e.h)); }
  /** Take back the last thing the person did. */
  undo(): void {
    // The board on the table stays as it is until the person puts it back, even after several undos.
    const { back } = this.save, game = back ? back.game : packGame(this.g), had = [...(back?.cards ?? []), ...this.shown];
    while (this.turns.length) {
      const log = this.log;
      let i = log.length - 1;
      while (i >= 0 && !log[i]!.h) i--;
      if (i >= 0) { log.length = i; break; }
      if (this.turns.length === 1) { log.length = 0; break; }
      this.turns.pop();
    }
    this.restore();
    this.before = unpackGame(game)!;
    this.save.back = { game, cards: [...new Set(had)].filter((c) => !this.shown.has(c)) };
  }
}
export type { Act };

const KEY = 'wotr.game.v1';
/** The game as it is stored. Older turns are only needed to take moves back, so a few are enough;
 *  their history is kept. */
export function trimmed(t: Table, keep = 4): Save {
  const { turns, past = [], ...rest } = t.save, cut = Math.max(0, turns.length - keep);
  return { ...rest, turns: turns.slice(cut), past: [...past, ...turns.slice(0, cut).flatMap((x) => x.story ?? [])] };
}
/** A game from storage or a file, or null if it is not one this version can play. */
export function openSave(x: unknown): Table | null {
  const s = x as Save;
  if (!s || s.v !== 1 || !Array.isArray(s.turns) || s.turns.length === 0) return null;
  // The answers of a turn are only taken out of the list once they work, so keep them safe while trying.
  const last = s.turns[s.turns.length - 1]!, log = Array.isArray(last?.log) ? last.log.slice() : [];
  try { return new Table(s); } catch { /* perhaps the rules were corrected since: see below */ }
  try {
    // Better to play this turn again than to lose the game.
    s.turns = [...s.turns.slice(0, -1), { ...last, log: [] }];
    return log.length ? new Table(s) : null;
  } catch { return null; }
}
export function loadGame(storage: Storage | undefined): Table | null {
  try { return openSave(JSON.parse(storage?.getItem(KEY) ?? 'null')); } catch { return null; }
}
export function saveGame(t: Table | null, storage: Storage | undefined): void {
  try {
    if (!t) storage?.removeItem(KEY);
    else storage?.setItem(KEY, JSON.stringify(trimmed(t)));
  } catch { /* full or private: the game goes on without saving */ }
}
