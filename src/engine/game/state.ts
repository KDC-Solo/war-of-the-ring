// The whole game. `clone` is cheap, because the computer players try out many moves on copies.

import { NATIONS } from '../regions';
import huntTiles from '../../../data/hunt-tiles.json';
import { ALL_FIGURES, START, START_POLITICS } from '../setup';
import {
  ARAGORN_CITIES, EDORAS, FP, HELMS_DEEP, HOME, MINAS_TIRITH, N, NAT, NATS, RIVENDELL, RN, ROHAN, SAURON, SET, SH, STRONGHOLD, VP,
  at, natSide, other, type Side,
} from './board';
import {
  AXE_AND_BOW, DENETHORS_FOLLY, HORN_OF_GONDOR, LAST_BATTLE, PALANTIR, POWER_TOO_GREAT, THREATS, TOM_BOMBADIL, WIZARDS_STAFF, WORMTONGUE,
} from './cardlist';

// ---- characters -------------------------------------------------------------------------------
export const GANDALF = 0, STRIDER = 1, LEGOLAS = 2, GIMLI = 3, BOROMIR = 4, MERRY = 5, PIPPIN = 6, GANDALF_WHITE = 7, ARAGORN = 8, SARUMAN = 9, WITCH_KING = 10, MOUTH = 11;
export interface Character {
  name: string;
  side: Side;
  level: number;
  leadership: number;
  /** Adds one to the Combat Strength of the Free Peoples army. */
  captain: boolean;
  /** Nations a Companion wakes by ending a move in one of their Cities or Strongholds. */
  wakes: readonly number[];
}
const all = NATS[FP];
const c = (name: string, side: Side, level: number, leadership: number, captain: boolean, wakes: readonly number[]): Character => ({ name, side, level, leadership, captain, wakes });
export const CHARACTERS: readonly Character[] = [
  c('Gandalf the Grey', FP, 3, 1, true, all), c('Strider', FP, 3, 1, true, [3]), c('Legolas', FP, 2, 1, true, [1]), c('Gimli', FP, 2, 1, true, [0]),
  c('Boromir', FP, 2, 1, true, [2]), c('Meriadoc', FP, 1, 1, false, all), c('Peregrin', FP, 1, 1, false, all),
  c('Gandalf the White', FP, 3, 1, true, all), c('Aragorn', FP, 3, 2, true, all),
  c('Saruman', SH, 0, 1, false, []), c('The Witch-king', SH, 99, 2, false, []), c('The Mouth of Sauron', SH, 3, 2, false, []),
];
export const CN = CHARACTERS.length;
/** Where a character can be, besides a region. */
export const IN_FELLOWSHIP = -1, GONE = -2, WAITING = -3;

// ---- dice and Hunt tiles -----------------------------------------------------------------------
/** Die results. A Muster/Army result can be used as either; Will of the West as anything. */
export type Face = 'character' | 'army' | 'muster' | 'event' | 'muster_army' | 'will' | 'eye';
export const DIE: Record<Side, readonly Face[]> = {
  0: ['character', 'character', 'muster', 'muster_army', 'event', 'will'],
  1: ['eye', 'character', 'army', 'muster', 'muster_army', 'event'],
};

export interface Tile { value: number | 'eye' | 'die'; reveal: boolean; stop: boolean; kind: 'standard' | 'fellowship' | 'shadow' }
interface RawTile { value: number | string; reveal?: boolean; stop?: boolean }
const raw = huntTiles as unknown as Record<string, RawTile[]>;
const tiles = (list: RawTile[], kind: Tile['kind']): Tile[] => list.map((t) => ({ value: t.value as Tile['value'], reveal: !!t.reveal, stop: !!t.stop, kind }));
export const TILES: readonly Tile[] = Object.entries(raw).filter(([, v]) => Array.isArray(v)).flatMap(([k, v]) =>
  tiles(v, k === 'standard' ? 'standard' : /fellowship/i.test(k) ? 'fellowship' : 'shadow'));
export const IN_POOL = 0, DRAWN = 1, ASIDE = 2, FOR_MORDOR = 3, REMOVED = 4;

// ---- the game ----------------------------------------------------------------------------------
export interface Game {
  turn: number;
  winner: Side | -1;
  won: '' | 'corruption' | 'ring' | 'shadow_conquest' | 'free_conquest';
  /** Figures on the board, at [nation * RN + region]. For Sauron, `ldr` counts the Nazgûl. */
  reg: Uint8Array; eli: Uint8Array; ldr: Uint8Array;
  /** Figures that can still come in, by nation. */
  resR: Uint8Array; resE: Uint8Array; resL: Uint8Array;
  /** Free Peoples figures lost for good, by nation. */
  deadR: Uint8Array; deadE: Uint8Array; deadL: Uint8Array;
  /** Who holds each settlement (-1: no settlement), and which strongholds are under siege. */
  ctrl: Int8Array; siege: Uint8Array;
  /** Political Track: 0 is the top box, 3 is At War. */
  pol: Uint8Array; act: Uint8Array;
  chr: Int16Array;
  /** The Ring-bearers' last known region, and steps moved since. */
  region: number; progress: number; hidden: boolean; corruption: number; guide: number;
  /** Step on the Mordor Track, or -1 outside Mordor. */
  mordor: number;
  dice: [Face[], Face[]];
  /** Dice in the Hunt Box: the Shadow's, and the Free Peoples dice that moved the Fellowship. */
  huntSh: number; huntFp: number;
  rings: [number, number]; ringUsed: [boolean, boolean];
  tile: Uint8Array;
  /** Draw piles and hands; pile 0 is Character, pile 1 is Strategy. Cards are numbers 0-23 + 24 * pile. */
  piles: [[number[], number[]], [number[], number[]]];
  hands: [number[], number[]];
  /** Event cards that stay in play on the table. */
  table: [number[], number[]];
  minionEver: boolean; messengerUsed: boolean;
  /** The Fellowship moved or hid on the Mordor Track this turn. */
  strove: boolean;
  seed: number;
}

/** Next random number in [0, 1); it advances the game's own seed, so a game can be replayed. */
export function random(g: Game): number {
  g.seed = (g.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(g.seed ^ (g.seed >>> 15), 1 | g.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const roll = (g: Game): number => 1 + Math.floor(random(g) * 6);
export function shuffle<T>(g: Game, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random(g) * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

export function newGame(seed: number): Game {
  const g: Game = {
    turn: 0, winner: -1, won: '',
    reg: new Uint8Array(N * RN), eli: new Uint8Array(N * RN), ldr: new Uint8Array(N * RN),
    resR: new Uint8Array(N), resE: new Uint8Array(N), resL: new Uint8Array(N),
    deadR: new Uint8Array(N), deadE: new Uint8Array(N), deadL: new Uint8Array(N),
    ctrl: Int8Array.from(HOME), siege: new Uint8Array(RN),
    pol: new Uint8Array(N), act: new Uint8Array(N),
    chr: new Int16Array(CN).fill(WAITING),
    region: RIVENDELL, progress: 0, hidden: true, corruption: 0, guide: GANDALF, mordor: -1,
    dice: [[], []], huntSh: 0, huntFp: 0, rings: [3, 0], ringUsed: [false, false],
    tile: Uint8Array.from(TILES, (t) => (t.kind === 'standard' ? IN_POOL : ASIDE)),
    piles: [[[], []], [[], []]], hands: [[], []], table: [[], []],
    minionEver: false, messengerUsed: false, strove: false, seed: seed | 0,
  };
  NATIONS.forEach((name, n) => {
    const f = { ...ALL_FIGURES[name] };
    for (const [id, a] of Object.entries(START[name])) {
      const i = n * RN + at(id);
      g.reg[i] = a.regular; g.eli[i] = a.elite; g.ldr[i] = a.leader;
      f.regular -= a.regular; f.elite -= a.elite; f.leader -= a.leader;
    }
    g.resR[n] = f.regular; g.resE[n] = f.elite; g.resL[n] = f.leader;
    g.pol[n] = START_POLITICS[name].box; g.act[n] = START_POLITICS[name].active ? 1 : 0;
  });
  for (let i = GANDALF; i <= PIPPIN; i++) g.chr[i] = IN_FELLOWSHIP;
  for (const s of [FP, SH] as const) for (const p of [0, 1] as const) g.piles[s][p] = shuffle(g, Array.from({ length: 24 }, (_, i) => i + 24 * p));
  return g;
}

export const clone = (g: Game): Game => ({
  ...g,
  reg: g.reg.slice(), eli: g.eli.slice(), ldr: g.ldr.slice(),
  resR: g.resR.slice(), resE: g.resE.slice(), resL: g.resL.slice(),
  deadR: g.deadR.slice(), deadE: g.deadE.slice(), deadL: g.deadL.slice(),
  ctrl: g.ctrl.slice(), siege: g.siege.slice(), pol: g.pol.slice(), act: g.act.slice(), chr: g.chr.slice(), tile: g.tile.slice(),
  dice: [g.dice[0].slice(), g.dice[1].slice()], rings: [...g.rings], ringUsed: [...g.ringUsed],
  piles: [[g.piles[0][0].slice(), g.piles[0][1].slice()], [g.piles[1][0].slice(), g.piles[1][1].slice()]],
  hands: [g.hands[0].slice(), g.hands[1].slice()], table: [g.table[0].slice(), g.table[1].slice()],
});

// ---- armies ------------------------------------------------------------------------------------
/** A group of figures: counts by nation, plus characters. */
export interface Stack { reg: number[]; eli: number[]; ldr: number[]; chars: number[] }
export const emptyStack = (): Stack => ({ reg: [0, 0, 0, 0, 0, 0, 0, 0], eli: [0, 0, 0, 0, 0, 0, 0, 0], ldr: [0, 0, 0, 0, 0, 0, 0, 0], chars: [] });
export const copyStack = (s: Stack): Stack => ({ reg: s.reg.slice(), eli: s.eli.slice(), ldr: s.ldr.slice(), chars: s.chars.slice() });
const sum = (a: readonly number[]) => a[0]! + a[1]! + a[2]! + a[3]! + a[4]! + a[5]! + a[6]! + a[7]!;
export const stackUnits = (s: Stack): number => sum(s.reg) + sum(s.eli);
export const stackLeaders = (s: Stack): number => sum(s.ldr);

export function unitsAt(g: Game, side: Side, r: number): number {
  let t = 0;
  for (const n of NATS[side]) t += g.reg[n * RN + r]! + g.eli[n * RN + r]!;
  return t;
}
export const nazgulAt = (g: Game, r: number): number => g.ldr[SAURON * RN + r]!;

/** Every figure a side has in a region. */
export function armyAt(g: Game, side: Side, r: number): Stack {
  const s = emptyStack();
  for (const n of NATS[side]) { const i = n * RN + r; s.reg[n] = g.reg[i]!; s.eli[n] = g.eli[i]!; s.ldr[n] = g.ldr[i]!; }
  for (let i = 0; i < CN; i++) if (g.chr[i] === r && CHARACTERS[i]!.side === side) s.chars.push(i);
  return s;
}

/** Saruman makes every Isengard Elite count as a Leader too. */
export const whiteHand = (g: Game): boolean => g.chr[SARUMAN]! >= 0;
/** Can this group be moved by a Character die? */
export const isLed = (g: Game, s: Stack): boolean => stackLeaders(s) > 0 || s.chars.length > 0 || (whiteHand(g) && s.eli[5]! > 0);
/** Combat Strength. `silenced` characters add nothing. */
export const strength = (s: Stack, silenced: readonly number[] = []): number =>
  stackUnits(s) + s.chars.reduce((t, i) => t + (CHARACTERS[i]!.captain && !silenced.includes(i) ? 1 : 0), 0);
export const nazgulLeadership = (s: Stack): number => s.ldr[SAURON]! + (s.chars.includes(WITCH_KING) ? 2 : 0);
export function leadership(g: Game, s: Stack, noNazgul = false, silenced: readonly number[] = []): number {
  let t = stackLeaders(s) + (whiteHand(g) ? s.eli[5]! : 0);
  for (const i of s.chars) if (!silenced.includes(i)) t += CHARACTERS[i]!.leadership;
  return noNazgul ? t - nazgulLeadership(s) : t;
}

// ---- questions the rules ask often ---------------------------------------------------------------
export const companions = (g: Game): number[] => { const l = []; for (let i = 0; i <= PIPPIN; i++) if (g.chr[i] === IN_FELLOWSHIP) l.push(i); return l; };
export const victoryPoints = (g: Game, side: Side): number => {
  let t = 0;
  for (let r = 0; r < RN; r++) if (VP[r] && HOME[r] !== side && g.ctrl[r] === side) t += VP[r]!;
  return t;
};
export const atWar = (g: Game, n: number): boolean => g.pol[n] === 3;
/** Free for a side: no enemy army and no settlement in enemy hands, unless that side is besieging it. */
export const isFree = (g: Game, side: Side, r: number): boolean =>
  g.siege[r] ? g.ctrl[r] !== side : g.ctrl[r] !== other(side) && unitsAt(g, other(side), r) === 0;
/** Free for an army to move into: an empty enemy settlement counts too. */
export const canEnter = (g: Game, side: Side, r: number): boolean => !(side === SH && barred(g, r)) && (g.siege[r] ? g.ctrl[r] !== side : unitsAt(g, other(side), r) === 0);
/** Under siege, and this side is the one inside. */
export const besieged = (g: Game, side: Side, r: number): boolean => g.siege[r] === 1 && g.ctrl[r] === side;
export const unconquered = (g: Game, r: number): boolean => g.ctrl[r] === HOME[r];
export const strongholdOf = (g: Game, side: Side, r: number): boolean => SET[r] === STRONGHOLD && g.ctrl[r] === side;
export const strongholdUnderSiegeBy = (g: Game, side: Side, r: number): boolean => g.siege[r] === 1 && g.ctrl[r] !== side;
export const canCrownAragorn = (g: Game): boolean => ARAGORN_CITIES.includes(g.chr[STRIDER]!) && g.ctrl[g.chr[STRIDER]!] === FP;

// ---- cards on the table ----------------------------------------------------------------------------
/** Some cards on the table are lost when their condition is. */
function holds(g: Game, card: number, side: Side): boolean {
  const inside = (i: number) => g.chr[i] === IN_FELLOWSHIP;
  if (side === FP) switch (card) {
    case AXE_AND_BOW: return inside(GIMLI) || inside(LEGOLAS);
    case HORN_OF_GONDOR: return inside(BOROMIR);
    case WIZARDS_STAFF: return inside(GANDALF);
    case LAST_BATTLE: { const r = g.chr[ARAGORN]!; return r >= 0 && unitsAt(g, FP, r) > 0 && !(NAT[r]! >= 0 && NAT[r]! < 5); }
    default: return true;
  }
  if (card === PALANTIR || card === WORMTONGUE) return g.chr[SARUMAN]! >= 0;
  return card !== DENETHORS_FOLLY || besieged(g, FP, MINAS_TIRITH);
}
export const couldStay = holds;
export const onTable = (g: Game, side: Side, card: number): boolean => g.table[side].includes(card) && holds(g, card, side);
export function offTable(g: Game, side: Side, card: number): void { const i = g.table[side].indexOf(card); if (i >= 0) g.table[side].splice(i, 1); }
export function tidyTable(g: Game): void { for (const s of [FP, SH] as const) if (g.table[s].length) g.table[s] = g.table[s].filter((c) => holds(g, c, s)); }

const ELVEN_REFUGES: readonly number[] = ['lorien', 'rivendell', 'grey_havens'].map(at);
const TOMS_LAND: readonly number[] = ['old_forest', 'the_shire', 'buckland'].map(at);
/** Regions the Shadow's armies may not enter or attack, because of a card. */
export const barred = (g: Game, r: number): boolean =>
  g.table[FP].length > 0 && ((ELVEN_REFUGES.includes(r) && onTable(g, FP, POWER_TOO_GREAT)) || (TOMS_LAND.includes(r) && onTable(g, FP, TOM_BOMBADIL)));

// ---- politics --------------------------------------------------------------------------------------
/** What woke or moved a nation: some cards care. */
export type Cause = 'companion' | 'declared' | 'attacked' | 'entered' | 'other';
/** Turn a nation to its active side. Wormtongue keeps Rohan asleep in most cases. */
export function activate(g: Game, n: number, cause: Cause = 'other', r = -1): void {
  if (g.act[n]) return;
  if (n === ROHAN && g.table[SH].includes(WORMTONGUE)) {
    const near = (cause === 'declared' || cause === 'attacked') && (r === EDORAS || r === HELMS_DEEP);
    if (cause !== 'companion' && !near && onTable(g, SH, WORMTONGUE)) return;
    offTable(g, SH, WORMTONGUE);
  }
  g.act[n] = 1;
}
export const canAdvance = (g: Game, n: number): boolean => g.pol[n]! < 2 || (g.pol[n] === 2 && g.act[n] === 1);
export function advance(g: Game, n: number, cause: Cause = 'other'): void {
  if (!canAdvance(g, n)) return;
  g.pol[n]!++;
  if (n < 5 && (cause === 'attacked' || cause === 'companion')) offTable(g, SH, THREATS);
}

/** An army has arrived in a region: wake the nation, take the settlement or begin the siege. */
export function arrive(g: Game, side: Side, r: number): void {
  const n = NAT[r]!;
  if (side === SH && n >= 0 && natSide(n) === FP) activate(g, n, 'entered', r);
  if (g.ctrl[r] !== other(side) || g.siege[r]) return;
  if (unitsAt(g, other(side), r) === 0) capture(g, side, r);
  else { g.siege[r] = 1; trim(g, other(side), r, 5); }
}

export function capture(g: Game, side: Side, r: number): void {
  g.ctrl[r] = side; g.siege[r] = 0;
  if (HOME[r] !== side) advance(g, NAT[r]!);
}

/** Put figures over the limit back with the reinforcements, Regulars first. */
export function trim(g: Game, side: Side, r: number, max: number): void {
  let over = unitsAt(g, side, r) - max;
  for (const kind of ['reg', 'eli'] as const) for (const n of NATS[side]) {
    const i = n * RN + r;
    while (over > 0 && g[kind][i]! > 0) { g[kind][i]!--; g[kind === 'reg' ? 'resR' : 'resE'][n]!++; over--; }
  }
}

/** Put a region in order after figures left it or died there. */
export function settle(g: Game, r: number): void {
  if (g.siege[r]) {
    const inside = g.ctrl[r] as Side;
    if (unitsAt(g, other(inside), r) === 0) g.siege[r] = 0;
    else if (unitsAt(g, inside, r) === 0) capture(g, other(inside), r);
  }
  // Free Peoples Leaders cannot be anywhere without units.
  if (unitsAt(g, FP, r) === 0) for (const n of NATS[FP]) { const i = n * RN + r; g.deadL[n]! += g.ldr[i]!; g.ldr[i] = 0; }
}

export function moveStack(g: Game, s: Stack, from: number, to: number): void {
  for (let n = 0; n < N; n++) {
    const a = n * RN + from, b = n * RN + to;
    g.reg[a]! -= s.reg[n]!; g.reg[b]! += s.reg[n]!;
    g.eli[a]! -= s.eli[n]!; g.eli[b]! += s.eli[n]!;
    g.ldr[a]! -= s.ldr[n]!; g.ldr[b]! += s.ldr[n]!;
  }
  for (const i of s.chars) g.chr[i] = to;
}

export function win(g: Game, side: Side, won: Game['won']): void { if (g.winner < 0) { g.winner = side; g.won = won; } }
export function corrupt(g: Game, by: number): void {
  g.corruption = Math.max(0, Math.min(12, g.corruption + by));
  if (g.corruption >= 12) win(g, SH, 'corruption');
}
