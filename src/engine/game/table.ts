// A game at the table: a person plays one side on the real board, the app plays the other.
//
// Everything that happens is a list of answers to the questions the rules ask. So a saved game is the
// position at the start of each turn plus the answers since, and undo is just leaving off the last ones.

import { problem, usedAs, type Act, type Choice } from './actions';
import { chance, type Ask, type Pick } from './ask';
import { SKILLS, STYLES, bot, preview, type Player, type Skill } from './bot';
import { FP, SH, other, type Side } from './board';
import { FACE_NAME, changes, describeChoice, items, movesOf, reason, stepText, type Change, type Item } from './describe';
import { outcome, type Deed, type Outcome } from './outcome';
import { combatFits, watch, type Battle, type Tally } from './battle';
import { CARDS, CREBAIN, pileOf } from './cardlist';
import { cardProblem } from './cards';
import { HAND } from './hand';
import { clone, newGame, type Face, type Game } from './state';
import { turn } from './turn';

export interface Entry {
  a: unknown;
  /** Given by the person, so undo stops here. */
  h?: 1;
  /** Cards from the person's real hand, shown with this answer. */
  card?: number | number[];
  /** What the person had said about their hand since the last answer, in order. */
  steps?: Step[];
  /** The same in saves of version 0.8.0 and 0.8.1: only the cards told. */
  know?: number[];
}
/** The person says which cards they hold (the whole list), or that they hold one more or one less of a deck than the app counted. */
type Step = { know: number[] } | { fix: [pile: 0 | 1, by: 1 | -1] };
type Packed = Record<string, unknown>;
type Pick_<T extends Game> = { piles: T['piles']; hands: T['hands'] };
/** One thing that happened, for the history: ready to read, without the game that made it. */
export interface Story {
  turn: number;
  /** Who acted, or -1 for what happens between the actions. */
  side: 0 | 1 | -1;
  title: string; lines: string[]; why?: string;
  /** What it came to. */
  result?: Outcome;
  /** Dice, cards and choices along the way, and what changed on the board. */
  items: Item[]; changes: Change[];
  regions: number[]; arrows: [number, number][];
}
export interface TurnRecord { start: Packed; shown: number[]; known?: number[]; log: Entry[]; story?: Story[] }
export interface Save {
  v: 1; seed: number; turns: TurnRecord[]; skill?: Skill;
  /** The side the person plays. Older games do not say: the Free Peoples. */
  me?: Side;
  /** After an undo: how the real board still stands, and the cards to take back in hand. */
  back?: { game: Packed; cards: number[] };
  /** What was said about the hand since the last answer. */
  steps?: Step[];
  /** The same in saves of version 0.8.0 and 0.8.1. */
  know?: number[];
  /** Cards of each deck the person would rather not tell. */
  skip?: [number, number];
  /** The person's last action of the turn before this one, until they answer something again. */
  own?: { choice: Choice; before: Packed; from: Packed; to: Packed; news: News[] };
  /** The history of turns too old to be taken back. */
  past?: Story[];
}
/** What the app would do in the person's place. */
export interface Hint {
  answer: unknown; why: string | null;
  /** The real card to show with the answer. */
  card?: number;
}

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
  /** `target`: the lowest die that hits, once it is known. */
  | { n: 'dice'; q: Extract<Ask, { type: 'dice' }>; dice: number[]; target?: number }
  | { n: 'tally'; t: Tally }
  | { n: 'rolled'; side: 0 | 1; dice: string[] }
  | { n: 'tile'; tile: number }
  | { n: 'companion'; who: number }
  /** `card`: the one that goes, if the person told the app about it. `rest`: it is one they did not tell. */
  | { n: 'stolen'; card?: number; rest?: boolean }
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
  putInHand(g, me, card, keep);
}
function putInHand(g: Game, me: Side, card: number, keep: readonly number[]): void {
  const hand = g.hands[me];
  if (!hand.includes(card)) {
    const p = pileOf(card), i = hand.findIndex((c) => pileOf(c) === p && !keep.includes(c));
    if (i < 0) throw new Error('You hold no card from that deck.');
    const stand = hand[i]!, pile = g.piles[me][p], k = pile.indexOf(card);
    hand[i] = card;
    if (k >= 0) pile[k] = stand;
  }
}
const inDeck = (cards: readonly number[], p: number): number => cards.filter((c) => pileOf(c) === p).length;
/** The cards the person could be holding: not shown yet, from a deck they hold cards of. `known`: what they told.
 *  Once every card of a deck is known, it can only be one of those. */
export function possibleCards(g: Game, shown: ReadonlySet<number>, me: Side = FP, known: readonly number[] = []): number[] {
  const open = [0, 1].map((p) => inDeck(g.hands[me], p) > inDeck(known, p));
  return Array.from({ length: 48 }, (_, c) => c).filter((c) => known.includes(c) || (!shown.has(c) && !g.table[me].includes(c) && open[pileOf(c)]));
}

export class Table {
  g!: Game;
  stop!: Stop;
  news: News[] = [];
  /** The position when the person last acted: the board on the table still looks like this. */
  before!: Game;
  shown = new Set<number>();
  private told: number[] = [];
  /** What was said since the last answer: the next one records it. */
  private steps: Step[] = [];
  /** The app's own player. */
  private rival!: Player;
  private rules!: ReturnType<typeof turn>;
  private now!: IteratorResult<Ask, void>;
  private turns: TurnRecord[];
  /** The app's action now being carried out. */
  private doing: Choice | null = null;
  /** The position when that action began, to say what it was for. */
  from: Game | null = null;
  /** The person's action that just ended, if nothing was asked since. `before`: how the board on the table stood.
   *  `cut`: how much of the news belongs to it. */
  own: (Deed & { before: Game; cut: number }) | null = null;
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
    const { back, know, steps, skip } = save, game = back && unpackGame(back.game);
    delete save.back; delete save.know;
    this.restore();
    for (const s of steps ?? []) this.say(s);
    if (know) this.tell(this.fitting(know));
    if (skip) save.skip = skip;
    // It is not among the answers of this turn, so it has to come from the save.
    const o = save.own, [before, from, to] = o ? [o.before, o.from, o.to].map(unpackGame) : [];
    if (o && before && from && to) this.own = { side: this.me, choice: o.choice, before, from, to, news: o.news, ended: true, cut: 0 };
    if (back && game) { this.before = game; save.back = back; }
  }
  static start(seed: number, skill: Skill, me: Side = FP): Table { return new Table({ v: 1, seed, turns: [], skill, me }); }
  /** How the app plays the Free Peoples in this game. */
  get style(): (typeof STYLES)[number] { return STYLES[(this.save.seed >>> 3) % STYLES.length]!; }

  /** The app's action in progress or just finished, with all that happened in it. */
  get deed(): Deed | null {
    return this.doing && this.from ? { side: this.them, choice: this.doing, from: this.from, to: this.g, news: this.page.news, ended: !!this.now.done } : null;
  }

  // ---- the person's own cards, as far as they care to tell ----
  /** The cards in hand the person has told the app about. The app's own player never looks at them. */
  get known(): number[] { return this.told; }
  /** How many cards of each deck the app does not know. */
  get unknown(): [number, number] { const h = this.g.hands[this.me]; return [inDeck(h, 0) - inDeck(this.told, 0), inDeck(h, 1) - inDeck(this.told, 1)]; }
  /** How many of those it has not asked about yet. */
  get unasked(): [number, number] { const u = this.unknown, s = this.save.skip ?? [0, 0]; return [Math.max(0, u[0] - s[0]), Math.max(0, u[1] - s[1])]; }
  /** "Do not ask me about these." */
  skipCards(): void { this.save.skip = this.unknown; }
  /** What the person could be holding. */
  possible(): number[] { return possibleCards(this.g, this.shown, this.me, this.told); }
  /** The person says what they hold: the whole list each time, so that it can also be put right. */
  tell(cards: readonly number[]): void {
    const list = [...new Set(cards)], hand = this.g.hands[this.me];
    for (const p of [0, 1]) if (inDeck(list, p) > inDeck(hand, p)) throw new Error('You do not hold that many cards of that deck.');
    if (list.some((c) => this.shown.has(c) || this.g.table[this.me].includes(c))) throw new Error('That card has already been played.');
    this.say({ know: list });
  }
  /** Can the person say they hold one more, or one less, of this deck than the app counted? Not while it asks about cards. */
  canRecount(p: 0 | 1, by: 1 | -1): boolean {
    const s = this.stop, hand = this.g.hands[this.me];
    if (s.type === 'over' || (s.type === 'pick' && ['discard', 'combat_card', 'next_card', 'lose_card', 'strip_card'].includes(s.q.why))) return false;
    return by > 0 ? hand.length < HAND && this.g.piles[this.me][p].length > 0 : this.unknown[p] > 0;
  }
  /** The real hand has one more, or one less, of this deck. */
  recount(p: 0 | 1, by: 1 | -1): void { if (this.canRecount(p, by)) this.say({ fix: [p, by] }); }
  /** Take in something the person says about their hand, and remember to record it. */
  private say(s: Step): void { this.hear(s); this.steps.push(s); this.save.steps = this.steps; }
  private hear(s: Step): void {
    if ('know' in s) return this.learn(s.know);
    const [p, by] = s.fix, { me } = this;
    // The cards on the table were right all along, so nothing has to be drawn or put back for it.
    const shift = (piles: Game['piles'], hands: Game['hands']): void => {
      if (by > 0) { const c = piles[me][p].shift(); if (c !== undefined) hands[me].push(c); return; }
      const i = hands[me].findIndex((c) => pileOf(c) === p && !this.told.includes(c));
      if (i >= 0) piles[me][p].unshift(...hands[me].splice(i, 1));
    };
    for (const g of new Set([this.g, this.before, this.page.from, ...(this.from ? [this.from] : []), ...(this.own ? [this.own.before, this.own.from, this.own.to] : [])])) shift(g.piles, g.hands);
    if (this.save.back) { const b = this.save.back.game as unknown as Pick_<Game>; shift(b.piles, b.hands); }
  }
  /** What an answer on record said about the hand. */
  private recall(e: Entry): void {
    for (const s of e.steps ?? []) this.hear(s);
    if (e.know) this.learn(e.know);
  }
  private learn(list: readonly number[]): void {
    for (const c of list) putInHand(this.g, this.me, c, list);
    this.told = [...list];
  }
  /** Those of these cards that could be in hand now, the first ones first. */
  private fitting(cards: readonly number[]): number[] {
    const room = [0, 1].map((p) => inDeck(this.g.hands[this.me], p));
    return [...new Set(cards)].filter((c) => !this.shown.has(c) && !this.g.table[this.me].includes(c) && room[pileOf(c)]!-- > 0);
  }

  /** Replay the last turn on record. */
  private restore(): void {
    const t = this.turns[this.turns.length - 1]!, g = unpackGame(t.start);
    if (!g) throw new Error('This saved game does not fit this version.');
    this.begin(g, t.shown, t.known);
    const log = t.log.splice(0);
    t.story = []; this.own = null;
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
    const told = choice && describeChoice(side as 0 | 1, choice), done = changes(from, this.g, this.me, movesOf(choice, news)), heard = items(news.filter((n) => n.n !== 'turn'), this.me);
    if (!told && !done.length && !heard.length) return null;
    const result = choice && side !== -1 ? outcome({ side, choice, from, to: this.g, news, ended: !!this.now.done }, this.me) : null;
    const why = side === this.them ? reason(from, this.g, this.them, this.me) : null;
    // Two steps of one nation would read the same, so say which step it was.
    const step = choice?.do === 'die' && choice.act.a === 'diplomacy' ? done.find((c) => c.c === 'say' && c.track) : undefined;
    const lines = step?.c === 'say' && step.track ? [stepText(step.track)] : told?.lines ?? [];
    return {
      turn: this.g.turn, side, title: told?.title ?? (begun ? 'The turn ends' : 'The turn begins'), lines, ...(why ? { why } : {}), ...(result ? { result } : {}),
      items: heard, changes: done, regions: told ? [...new Set([...told.from, ...told.to])] : [], arrows: told?.arrows ?? [],
    };
  }
  /** Finish the page being written, and start the next. */
  private turnPage(side: 0 | 1 | -1, choice: Choice | null): void {
    const done = this.written();
    if (done) (this.turns[this.turns.length - 1]!.story ??= []).push(done);
    this.page = { side, choice, from: clone(this.g), news: [] };
  }
  private begin(g: Game, shown: Iterable<number>, known: readonly number[] = []): void {
    this.g = g; this.told = [...known]; this.before = clone(g); this.shown = new Set(shown); this.news = [{ n: 'turn', turn: g.turn + 1 }];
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
      // The person's action is over when the rules ask for the next one, or end the turn. Setting a die aside or using a Ring is not worth a page.
      const { side, choice, from, news } = this.page;
      if ((!q || (q.type === 'pick' && q.why === 'action')) && !this.own && side === this.me && choice?.do === 'die' && choice.act.a !== 'skip')
        this.own = { side, choice, from, to: clone(this.g), news: [...news], ended: !q, before: this.before, cut: this.news.length };
      // The app's action is over as soon as the rules ask for the next one, or end the turn.
      if (this.doing && (!q || (q.type === 'pick' && q.why === 'action'))) {
        const e = replay.shift();
        if (!e) { this.stop = { type: 'rival', act: this.doing }; return; }
        this.recall(e);
        this.log.push(e); this.settled();
        this.doing = null;
        continue;
      }
      if (!q) {
        // Once only: an ended game may be looked at again.
        if (this.page.choice || this.page.news.length || changes(this.page.from, this.g, this.me).length) this.turnPage(-1, null);
        if (this.g.winner >= 0) { this.stop = { type: 'over' }; return; }
        this.turns.push({ start: packGame(this.g), shown: [...this.shown], ...(this.told.length ? { known: [...this.told] } : {}), log: [], story: [] });
        if (this.own) { const { choice, before, from, to, news } = this.own; this.save.own = { choice, before: packGame(before), from: packGame(from), to: packGame(to), news: [...news] }; }
        const kept = this.news;
        this.begin(this.g, this.shown, this.told);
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
      // A card taken by lot has to be one that is there.
      if (e && q.type === 'blind' && !(q.from as readonly unknown[]).includes(e.a)) e.a = luck;
      const entry: Entry = e ?? { a: q.type === 'pick' ? this.rival.decide(q, this.g) : luck };
      this.take(q, entry);
    }
  }
  private luck: unknown = null;

  private settled(): void { this.before = clone(this.g); this.news = []; this.own = null; delete this.save.back; delete this.save.own; }
  /** `said`: what the person just said about their hand. It is known already, and only has to be written down. */
  private take(q: Ask, e: Entry, said: Step[] = []): void {
    if (e.h) this.settled();
    this.recall(e);
    if (e.card !== undefined) { const cards = [e.card].flat(); for (const c of cards) {
      // A card nobody mentioned takes the place of one the app did not know, or else of one it was told wrongly.
      const p = pileOf(c), spare = this.g.hands[this.me].some((x) => pileOf(x) === p && !cards.includes(x) && !this.told.includes(x));
      showCard(this.g, this.me, this.shown, c, spare ? [...cards, ...this.told] : cards); this.shown.add(c); } this.paid = cards; }
    const a = e.a;
    if (q.type === 'pick' && q.why === 'action') this.turnPage(q.side, a as Choice);
    this.note(q, a);
    if (q.type === 'pick' && q.why === 'action') { this.rival.begin!(this.g, q.side, a as Choice); this.adviser.begin!(this.g, q.side, a as Choice); this.doing = q.side === this.them ? (a as Choice) : null; this.from = this.doing ? clone(this.g) : null; }
    this.rival.heard!(q, a); this.adviser.heard!(q, a);
    this.log.push(said.length ? { ...e, steps: said } : e);
    watch.tally = (x) => this.tallied(x);
    try { this.now = this.rules.next(a); } finally { watch.tally = null; }
    this.told = this.told.filter((c) => this.g.hands[this.me].includes(c));
  }
  /** The hits of a round are known: tell them, and mark the dice that hit. */
  private tallied(x: Tally): void {
    for (const why of x.part === 'card' ? ['combat_card'] : ['battle', 'reroll']) {
      const n = this.page.news.findLast((m) => m.n === 'dice' && m.q.why === why && m.q.side === x.side);
      if (n?.n === 'dice' && n.target === undefined) n.target = why === 'reroll' ? x.retarget : x.target;
    }
    const n: News = { n: 'tally', t: x };
    this.news.push(n); this.page.news.push(n);
  }
  private note(q: Ask, a: unknown): void {
    const say = (n: News): void => { this.news.push(n); this.page.news.push(n); };
    if (q.type === 'dice') {
      // A card of the Shadow may just have made this Hunt roll easier.
      const crebain = q.why.startsWith('hunt') && this.page.news.some((m) => m.n === 'pick' && m.q.why === 'use_table_card' && m.q.about === CREBAIN && m.a === true);
      return say({ n: 'dice', q, dice: a as number[], ...(q.why.startsWith('hunt') ? { target: Math.max(2, 6 - this.g.huntFp - (crebain ? 1 : 0)) } : {}) });
    }
    if (q.type === 'action_dice') return say({ n: 'rolled', side: q.side, dice: a as string[] });
    if (q.type === 'blind') return say(q.why === 'tile' ? { n: 'tile', tile: a as number } : q.why === 'companion' ? { n: 'companion', who: a as number } : this.told.includes(a as number) ? { n: 'stolen', card: a as number } : { n: 'stolen', ...(this.told.some((c) => pileOf(c) === 0) ? { rest: true } : {}) });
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
    const said = this.steps.length ? { steps: this.steps } : {};
    const live = this.steps;
    this.steps = []; delete this.save.steps;
    if (stop.type === 'rival') {
      this.log.push({ a: null, h: 1, ...said });
      this.settled(); this.doing = null;
    } else this.take(stop.q, { a, h: 1, ...(card !== undefined ? { card } : {}) }, live);
    this.go();
    if (this.save.skip) { const u = this.unknown, s = this.save.skip; this.save.skip = [Math.min(s[0], u[0]), Math.min(s[1], u[1])]; }
  }
  /** What the app would do here. Of the person's cards it considers only those they told it about. */
  hint(): Hint | null {
    const s = this.stop, { me } = this;
    if (s.type !== 'pick') return null;
    const g = clone(this.g), q = s.q;
    if (q.why === 'combat_card' || q.why === 'next_card' || q.why === 'discard') {
      const all = this.unknown[0] + this.unknown[1] === 0;
      if (!this.told.length || (q.why === 'discard' && !all)) return null;
      const options = q.why === 'discard' ? [...this.told]
        : q.why === 'next_card' ? [-1, ...this.told.filter((c) => pileOf(c) === 0 && !cardProblem(g, me, c))]
          // What is already on the table can be used too.
          : [-1, ...this.told.filter((c) => combatFits(g, (q.about as { battle: Battle }).battle, me, CARDS[me][c]!.combat, false)), ...(q.options as number[]).filter((c) => g.table[me].includes(c))];
      const answer = this.adviser.decide({ ...q, options } as Pick, g) as number;
      return { answer, why: null, ...(answer >= 0 && !g.table[me].includes(answer) ? { card: answer } : {}) };
    }
    if (q.why !== 'action') return { answer: this.adviser.decide(q, g), why: null };
    const options = (q.options as Choice[]).filter((c) => c.do !== 'die' || c.act.a !== 'card');
    for (const card of this.told) {
      const act: Act = { a: 'card', card };
      if (!problem(g, me, act)) for (const die of new Set(g.dice[me])) if (usedAs(g, me, die, act)) options.push({ do: 'die', die, act });
    }
    const answer = this.adviser.decide({ ...q, options }, g) as Choice;
    return { answer, why: answer.do === 'die' && answer.act.a !== 'skip' ? reason(g, preview(g, this.me, answer, 7), this.me, this.me) : null, ...(answer.do === 'die' && answer.act.a === 'card' ? { card: answer.act.card } : {}) };
  }
  /** Let the app roll for the person. */
  rollForMe(): void { this.answer(this.luck); }

  get canUndo(): boolean { return this.turns.some((t) => t.log.some((e) => e.h)); }
  /** What an undo would take back: the person's last step, in words, and what the app has done since. */
  lastStep(): { mine: string; lines: string[]; since: string[] } | null {
    const all = this.turns.flatMap((t) => t.log), i = all.findLastIndex((e) => e.h), e = all[i];
    if (!e) return null;
    const act = (x: unknown): Choice | null => (x && typeof x === 'object' && 'do' in x ? (x as Choice) : null);
    const since = all.slice(i + 1).flatMap((x) => { const c = act(x.a); return c ? [describeChoice(this.them, c).title] : []; });
    const c = act(e.a), card = [e.card ?? []].flat()[0];
    if (c) { const d = describeChoice(this.me, c); return { mine: d.title, lines: d.lines, since }; }
    const mine = e.a === null && this.doneWith(all, i) ? `Going on after ${this.them === SH ? 'the Shadow’s' : 'the Free Peoples’'} move`
      : Array.isArray(e.a) ? (typeof e.a[0] === 'string' ? `Your Action dice: ${e.a.map((f) => FACE_NAME[f as Face]).join(', ')}` : `Your dice roll: ${e.a.join(', ')}`)
        : card !== undefined ? `Your card: ${CARDS[this.me][card]!.name}` : 'Your last answer';
    return { mine, lines: [], since };
  }
  /** Was this empty answer the "go on" after an action of the app? Then an action of the app came before it, and no other "go on". */
  private doneWith(all: readonly Entry[], i: number): boolean {
    for (let k = i - 1; k >= 0; k--) { const a = all[k]!.a; if (a && typeof a === 'object' && 'do' in a) return !all[k]!.h; if (a === null && all[k]!.h) return false; }
    return false;
  }
  /** Take back the last thing the person did. */
  undo(): void {
    // The board on the table stays as it is until the person puts it back, even after several undos.
    const { back } = this.save, game = back ? back.game : packGame(this.g), had = [...(back?.cards ?? []), ...this.shown], told = this.told;
    let said = this.steps;
    while (this.turns.length) {
      const log = this.log;
      let i = log.length - 1;
      while (i >= 0 && !log[i]!.h) i--;
      if (i >= 0) { said = [...(log[i]!.steps ?? []), ...said]; log.length = i; break; }
      if (this.turns.length === 1) { log.length = 0; break; }
      this.turns.pop();
    }
    this.steps = []; delete this.save.steps; delete this.save.know; delete this.save.own;
    this.restore();
    // A count that was put right stays right.
    for (const s of said) if ('fix' in s && this.canRecount(...s.fix)) this.say(s);
    this.before = unpackGame(game)!;
    const cards = [...new Set(had)].filter((c) => !this.shown.has(c));
    this.save.back = { game, cards };
    // What the person told stays told: the cards they still held, and those they take back.
    const list = this.fitting([...this.told.filter((c) => told.includes(c) || cards.includes(c)), ...(told.length || this.told.length ? cards : []), ...told]);
    if (list.length !== this.told.length || list.some((c) => !this.told.includes(c))) this.tell(list);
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
