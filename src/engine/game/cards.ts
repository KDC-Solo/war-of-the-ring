// What the 96 Event cards do when played as events. (As Combat cards: see battle.ts.)

import { attacks, canFly, groupProblem, march, marchProblem, marches, able, splits, type Attack, type March } from './army';
import { pick, pickAny, rollDice, type Rules } from './ask';
import { alarm, attackProblem, battle, casualties, loseLeaders, retreat, retreats } from './battle';
import {
  ADJ, COAST, DWARVES, EAST_EDGE, EDORAS, ELVES, FANGORN, FP, GONDOR, HOME, ISENGARD, LORIEN, MINAS_MORGUL, MINAS_TIRITH, NAT, NATS, NORTH, ORTHANC,
  RN, ROHAN, SAURON, SET, SETTLEMENTS, SH, SOUTHRONS, STRONGHOLD, at, other, type Side,
} from './board';
import { CARDS, LAST_BATTLE, STAYS, pileOf } from './cardlist';
import { drawCards } from './hand';
import {
  GOLLUM, addSpecialTile, drawTile, groupLevel, huntRoll, loseCompanion, moveFellowship, newGuide, placeCompanions, pullTile, reach, reveal, stripCard,
} from './hunt';
import {
  ARAGORN, BOROMIR, CHARACTERS, GANDALF_WHITE, GIMLI, GONE, IN_FELLOWSHIP, IN_POOL, LEGOLAS, REMOVED, SARUMAN, STRIDER, TILES, WITCH_KING,
  activate, advance, armyAt, arrive, atWar, besieged, canEnter, companions, corrupt, couldStay, isFree, moveStack, nazgulAt, nazgulLeadership,
  settle, stackUnits, strongholdOf, trim, unconquered, unitsAt, type Game, type Stack,
} from './state';

// ---- small helpers ---------------------------------------------------------------------------------
const ALL: readonly number[] = Array.from({ length: RN }, (_, r) => r);
const [DALE, EREBOR, WOODLAND, ERED_LUIN, SHIRE, BREE, OSGILIATH, S_ITHILIEN, N_ITHILIEN, CARROCK, DOL_AMROTH, RIVENDELL, ERECH, LAMEDON, PELARGIR] = [
  'dale', 'erebor', 'woodland_realm', 'ered_luin', 'the_shire', 'bree', 'osgiliath', 'south_ithilien', 'north_ithilien', 'carrock', 'dol_amroth', 'rivendell',
  'erech', 'lamedon', 'pelargir'].map(at) as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
const [ANGMAR, N_DUNLAND, S_DUNLAND, UMBAR, MOUNT_GRAM, MORIA, DOL_GULDUR, GUNDABAD, GORGOROTH, NURN, ETTENMOORS, WEATHER_HILLS, TROLLSHAWS] = [
  'angmar', 'north_dunland', 'south_dunland', 'umbar', 'mount_gram', 'moria', 'dol_guldur', 'mount_gundabad', 'gorgoroth', 'nurn', 'ettenmoors',
  'weather_hills', 'trollshaws'].map(at) as [number, number, number, number, number, number, number, number, number, number, number, number, number];

const king = (g: Game): number => (g.chr[ARAGORN]! >= 0 ? ARAGORN : STRIDER);
const kingAt = (g: Game): number => g.chr[king(g)]!;
/** Companions on the map. */
export const abroad = (g: Game): number[] => CHARACTERS.flatMap((c, i) => (c.side === FP && g.chr[i]! >= 0 ? [i] : []));
const companionAt = (g: Game, r: number) => abroad(g).some((i) => g.chr[i] === r);
const allAtWar = (g: Game) => NATS[SH].every((n) => atWar(g, n));
const has = (g: Game, n: number, r: number) => g.reg[n * RN + r]! + g.eli[n * RN + r]! > 0;
/** Cards may bring figures into a free region, or into a friendly Stronghold under siege. */
const canRaise = (g: Game, side: Side, r: number): boolean => isFree(g, side, r) || besieged(g, side, r);

/** Bring in figures by card: as many as there are, whatever the nation's politics. */
function raise(g: Game, side: Side, n: number, what: 'regular' | 'elite' | 'leader', count: number, r: number): number {
  if (!canRaise(g, side, r)) return 0;
  const [stock, board] = what === 'regular' ? [g.resR, g.reg] : what === 'elite' ? [g.resE, g.eli] : [g.resL, g.ldr];
  // A Leader of the Free Peoples cannot stand alone.
  if (what === 'leader' && side === FP && unitsAt(g, FP, r) === 0) return 0;
  const k = Math.min(count, stock[n]!);
  stock[n]! -= k; board[n * RN + r]! += k;
  trim(g, side, r, besieged(g, side, r) ? 5 : 10);
  return k;
}
/** One unit, Regular or Elite as the player likes. */
function* raiseUnit(g: Game, side: Side, n: number, r: number): Rules {
  if (!canRaise(g, side, r)) return;
  const what = yield* pickAny(side, 'card_unit', [...(g.resE[n]! > 0 ? ['elite' as const] : []), ...(g.resR[n]! > 0 ? ['regular' as const] : [])], { nation: n, region: r });
  if (what) raise(g, side, n, what, 1, r);
}
function* unitAndLeader(g: Game, n: number, r: number): Rules { yield* raiseUnit(g, FP, n, r); raise(g, FP, n, 'leader', 1, r); }

/** Hits from a card. `all`: Nazgûl and Minions die with their army. */
function* strike(g: Game, side: Side, r: number, dice: number, target: number, all = false): Rules {
  const hits = (yield* rollDice(other(side), Math.min(5, dice), 'event')).filter((d) => d >= target).length;
  yield* wound(g, side, r, hits, all);
}
function* wound(g: Game, side: Side, r: number, hits: number, all: boolean): Rules {
  if (hits > 0) yield* casualties(g, side, r, hits);
  if (all && unitsAt(g, side, r) === 0) loseLeaders(g, side, r, armyAt(g, side, r));
  settle(g, r);
}

// ---- moving people ------------------------------------------------------------------------------------
export interface Group { chars: number[]; to: number }
const teams = (list: readonly number[]): number[][] => list.flatMap((a, i) => [[a], ...list.slice(i + 1).map((b) => [a, b])]);

/** How a card lets Companions travel. */
export interface Travel {
  ask: 'travel';
  extra?: number; level?: number; intoSiege?: boolean;
  /** From the Fellowship, or from the map. */
  inside: boolean; outside: boolean;
  /** Those who have moved with this card already. */
  moved?: number[];
}
/** Where a group of any size may go with a card. Empty: this group cannot go at all. */
export function travelReach(g: Game, how: Travel, chars: readonly number[]): number[] {
  const at = g.chr[chars[0] ?? -1];
  if (at === undefined || new Set(chars).size !== chars.length || chars.some((i) => CHARACTERS[i]!.side !== FP || g.chr[i] !== at || how.moved?.includes(i))) return [];
  const steps = (how.level ?? groupLevel(chars)) + (how.extra ?? 0);
  if (at === IN_FELLOWSHIP) return !how.inside ? [] : g.mordor >= 0 ? [GONE] : reach(g, g.region, g.progress + steps, how.intoSiege);
  return how.outside && at >= 0 ? reach(g, at, steps, how.intoSiege).filter((r) => r !== at) : [];
}
/** Which armies a card may move or send, when the person may choose the figures. */
export type Host = { ask: 'host' } & (
  /** Up to `steps` regions; to join another army (`gather`), or with a Companion. */
  | { how: 'trek'; side: Side; steps: number; gather?: boolean; used?: number[] }
  /** One region, for an army that has this figure with it. */
  | { how: 'move'; side: Side; led: Led; used: number[] }
  | { how: 'attack'; side: Side; led: Led; siege?: boolean }
  | { how: 'fleet'; side: Side } | { how: 'woses'; side: Side } | { how: 'help'; side: Side }
);
type Led = 'nazgul' | 'witchKing' | 'isengard' | null;
const isWith = (s: Stack, led: Led): boolean =>
  led === null || (led === 'nazgul' ? nazgulLeadership(s) > 0 : led === 'witchKing' ? s.chars.includes(WITCH_KING) : s.reg[ISENGARD]! + s.eli[ISENGARD]! > 0);
const LED_TEXT = { nazgul: 'A Nazgûl', witchKing: 'The Witch-king', isengard: 'An Isengard unit' };
/** The card lets the person move Nazgûl however they like. */
export interface Flight { ask: 'nazgul' }
export function flightProblem(g: Game, p: { nazgul: readonly { from: number; to: number; count: number }[]; witchKing?: number }): string | null {
  const left = new Map<number, number>();
  for (const { from, to, count } of p.nazgul) {
    const l = (left.get(from) ?? nazgulAt(g, from)) - count;
    if (l < 0 || count < 1) return 'Those Nazgûl are not there.';
    if (!canFly(g, to)) return 'Nazgûl cannot enter that Stronghold.';
    left.set(from, l);
  }
  return p.witchKing !== undefined && (g.chr[WITCH_KING]! < 0 || !canFly(g, p.witchKing)) ? 'The Witch-king cannot go there.' : null;
}
/** Why an answer that is not on a card's own list is against the rules, or null. */
export function customProblem(g: Game, about: unknown, answer: unknown): string | null {
  const a = about as Travel | Host | Flight | undefined;
  if (!a || answer === null || answer === 'move') return null;
  if (a.ask === 'nazgul') return flightProblem(g, answer as NazgulPlan);
  if (a.ask === 'travel') { const x = answer as Group; return travelReach(g, a, x.chars).includes(x.to) ? null : 'They cannot get there.'; }
  if (a.how === 'help') { const x = answer as Attack; return attackProblem(g, FP, x.from, x.to, x.army) ?? (x.from !== x.to && g.siege[x.to] && g.ctrl[x.to] === FP ? null : 'That army is not besieging a Stronghold.'); }
  if (a.how === 'attack') {
    const x = answer as Attack;
    if (!isWith(x.army, a.led)) return `${LED_TEXT[a.led!]} must be with this army.`;
    if (a.siege && (x.from !== x.to || g.ctrl[x.from] === a.side)) return 'Only an army around a Stronghold can do that.';
    return attackProblem(g, a.side, x.from, x.to, x.army);
  }
  if (a.how === 'move') {
    const x = answer as March;
    if (a.used.includes(x.from)) return 'That army has moved already.';
    return isWith(x.army, a.led) ? marchProblem(g, a.side, [x]) : `${LED_TEXT[a.led!]} must be with this army.`;
  }
  if (a.how === 'fleet') {
    const x = answer as March;
    if (x.from !== UMBAR || !gondorCoast.includes(x.to)) return 'The fleet sails from Umbar to the coast of Gondor.';
    for (let n = 0; n < 8; n++) if (!atWar(g, n) && x.army.reg[n]! + x.army.eli[n]! > 0) return 'A nation that is not At War cannot sail.';
    // Against an army in the way it is a battle, so only the landing itself is limited to ten.
    return groupProblem(g, a.side, x.from, x.army, [x.to], !canEnter(g, a.side, x.to));
  }
  if (a.how === 'woses') { const x = answer as March; return NAT[x.from] !== ROHAN || !woses(g).includes(x.to) ? 'That way is not open.' : groupProblem(g, FP, x.from, x.army, [x.to]); }
  const x = answer as Trek;
  const goal = x.path[x.path.length - 1]!;
  if (a.used?.includes(x.from)) return 'That army has moved already.';
  if (!a.gather && x.army.chars.length === 0) return 'A Companion must go with this army.';
  if (x.path.length < 1 || x.path.length > a.steps || besieged(g, a.side, x.from) || x.path.some((r, k) => !canEnter(g, a.side, r) || !ADJ[k ? x.path[k - 1]! : x.from]!.includes(r))) return 'That way is not open.';
  if (a.gather && (unitsAt(g, a.side, goal) === 0 || besieged(g, a.side, goal))) return 'It must end with another of your armies.';
  return groupProblem(g, a.side, x.from, x.army, x.path);
}
/** Ask, and hold the answer to the rules. */
function* choose<T>(g: Game, why: 'card_army' | 'card_companions' | 'card_nazgul', options: readonly T[], about: Travel | Host | Flight): Rules<T | undefined> {
  if (!options.length) return undefined;
  // Even one option on the list is a real choice: other figures could go.
  const a = (yield { type: 'pick', side: about.ask === 'travel' ? FP : about.ask === 'nazgul' ? SH : about.side, why, options, about }) as T;
  const wrong = customProblem(g, about, a);
  if (wrong) throw new Error(wrong);
  return a;
}

/** One group leaves the Fellowship (`inside`) or moves on the map (`outside`). */
function* sendGroup(g: Game, how: Omit<Travel, 'ask'>): Rules {
  const steps = (chars: number[]) => (how.level ?? groupLevel(chars)) + (how.extra ?? 0);
  const options: Group[] = [];
  if (how.inside) for (const chars of teams(companions(g))) {
    if (g.mordor >= 0) options.push({ chars, to: GONE });
    else for (const to of reach(g, g.region, g.progress + steps(chars), how.intoSiege)) options.push({ chars, to });
  }
  if (how.outside) for (const chars of teams(abroad(g))) {
    const from = g.chr[chars[0]!]!;
    if (chars.every((i) => g.chr[i] === from)) for (const to of reach(g, from, steps(chars), how.intoSiege)) if (to !== from) options.push({ chars, to });
  }
  const x = yield* choose<Group>(g, 'card_companions', options, { ask: 'travel', ...how });
  if (!x) return;
  const left = g.chr[x.chars[0]!] === IN_FELLOWSHIP;
  if (x.to === GONE) for (const i of x.chars) g.chr[i] = GONE; else placeCompanions(g, x.chars, x.to);
  if (left) yield* newGuide(g);
}
/** Any or all Companions on the map move, a group at a time. */
function* moveCompanions(g: Game): Rules {
  const moved = new Set<number>();
  for (;;) {
    const options: (Group | null)[] = [null];
    for (const chars of teams(abroad(g).filter((i) => !moved.has(i)))) {
      const from = g.chr[chars[0]!]!;
      if (chars.every((i) => g.chr[i] === from)) for (const to of reach(g, from, groupLevel(chars))) if (to !== from) options.push({ chars, to });
    }
    if (options.length === 1) return;
    const x = yield* choose<Group | null>(g, 'card_companions', options, { ask: 'travel', inside: false, outside: true, moved: [...moved] });
    if (!x) return;
    placeCompanions(g, x.chars, x.to);
    x.chars.forEach((i) => moved.add(i));
  }
}

export interface NazgulPlan { goal: number; nazgul: { from: number; to: number; count: number }[]; witchKing?: number }
/** Sensible flights: everyone gathers at the Ring-bearers, or with an army that has a battle in reach. */
export function nazgulPlans(g: Game): NazgulPlan[] {
  const goals = new Set([...(g.mordor < 0 ? [g.region] : []), ...attacks(g, SH).map((x) => x.from)]);
  return [...goals].filter((to) => canFly(g, to)).map((goal) => ({
    goal,
    nazgul: ALL.filter((r) => r !== goal && nazgulAt(g, r) > 0).map((from) => ({ from, to: goal, count: nazgulAt(g, from) })),
    ...(g.chr[WITCH_KING]! >= 0 && g.chr[WITCH_KING] !== goal ? { witchKing: goal } : {}),
  })).filter((p) => p.nazgul.length || p.witchKing !== undefined);
}
export function flyNazgul(g: Game, p: { nazgul: readonly { from: number; to: number; count: number }[]; witchKing?: number }): void {
  for (const m of p.nazgul) { g.ldr[SAURON * RN + m.from]! -= m.count; g.ldr[SAURON * RN + m.to]! += m.count; }
  if (p.witchKing !== undefined) g.chr[WITCH_KING] = p.witchKing;
}
function* moveNazgul(g: Game): Rules {
  const p = yield* choose<NazgulPlan | null>(g, 'card_nazgul', [null, ...nazgulPlans(g)], { ask: 'nazgul' });
  if (p) flyNazgul(g, p);
}
const nazgulWithRing = (g: Game) => g.mordor < 0 && (nazgulAt(g, g.region) > 0 || g.chr[WITCH_KING] === g.region);
const nazgulCount = (s: Stack) => s.ldr[SAURON]! + (s.chars.includes(WITCH_KING) ? 1 : 0);

// ---- moving armies --------------------------------------------------------------------------------------
export interface Trek { from: number; army: Stack; path: number[] }
/** Moves of up to `steps` regions, picking up and dropping nobody on the way. */
function treks(g: Game, side: Side, steps: number, starts: (r: number) => boolean, army: (s: Stack) => boolean, ends: (r: number, from: number) => boolean): Trek[] {
  const out: Trek[] = [];
  for (const from of ALL) {
    if (unitsAt(g, side, from) === 0 || besieged(g, side, from) || !starts(from)) continue;
    const all = armyAt(g, side, from);
    // Nations at peace stay at home, so those units come only while the road is inside their borders.
    const paths = new Map<number, number[]>([[from, []]]);
    let edge = [from];
    for (let s = 0; s < steps; s++) {
      const next: number[] = [];
      for (const x of edge) for (const y of ADJ[x]!) if (!paths.has(y) && canEnter(g, side, y)) { paths.set(y, [...paths.get(x)!, y]); next.push(y); }
      edge = next;
    }
    for (const [to, path] of paths) {
      if (!path.length || !ends(to, from)) continue;
      const fit = able(all, (n) => atWar(g, n) || path.every((r) => NAT[r]! < 0 || NAT[r] === n));
      const room = 10 - unitsAt(g, side, to);
      for (const a of splits(fit)) {
        const rest = unitsAt(g, side, from) - stackUnits(a);
        if (stackUnits(a) > room || !army(a) || (rest === 0 && NATS[side].some((n) => n !== SAURON && all.ldr[n]! > a.ldr[n]!))) continue;
        out.push({ from, army: a, path });
      }
    }
  }
  return out;
}
function trek(g: Game, side: Side, t: Trek): void {
  let from = t.from;
  for (const to of t.path) { moveStack(g, t.army, from, to); settle(g, from); arrive(g, side, to); from = to; }
  trim(g, side, from, 10);
}
/** Several armies move one region each, each with a certain figure if `led`. No army moves twice. */
function* moveArmies(g: Game, side: Side, count: number, led: Led): Rules {
  const used = new Set<number>();
  for (let k = 0; k < count; k++) {
    const options = marches(g, side).filter((x) => !used.has(x.from) && isWith(x.army, led));
    if (!options.length) return;
    const m = yield* choose<March | null>(g, 'card_army', [null, ...options], { ask: 'host', how: 'move', side, led, used: [...used] });
    if (!m) return;
    march(g, side, [m]);
    used.add(m.from); used.add(m.to);
  }
}
/** One army moves, or attacks, or neither. */
function* moveOrAttack(g: Game, armies: number, led: Led): Rules {
  const options: (null | 'move' | Attack)[] = [null, ...(marches(g, SH).some((m) => isWith(m.army, led)) ? ['move' as const] : []), ...attacks(g, SH).filter((x) => isWith(x.army, led))];
  if (options.length === 1) return;
  const x = yield* choose<null | 'move' | Attack>(g, 'card_army', options, { ask: 'host', how: 'attack', side: SH, led });
  if (x === 'move') yield* moveArmies(g, SH, armies, led);
  else if (x) yield* battle(g, SH, x.from, x.to, x.army);
}

// ---- the cards ------------------------------------------------------------------------------------------
interface Effect {
  /** The condition in bold on the card (and that it can do something at all, if it needs a target). */
  when?: (g: Game) => boolean;
  play: (g: Game) => Rules;
}
const tileCard = (value: number | string, kind: string, nth = 0): Effect => {
  const i = TILES.map((t, k) => (t.kind === kind && t.value === value ? k : -1)).filter((k) => k >= 0)[nth]!;
  return { play: function* (g) { addSpecialTile(g, i); } };
};
const onTheTable = (when?: (g: Game) => boolean): Effect => ({ ...(when ? { when } : {}), play: function* () {} });
const recruitCard = (play: (g: Game) => Rules, when?: (g: Game) => boolean): Effect => ({ ...(when ? { when } : {}), play });

const ents: Effect = {
  when: (g) => g.chr[GANDALF_WHITE]! >= 0 && companionAt(g, FANGORN),
  play: function* (g) {
    if (unitsAt(g, SH, ORTHANC) > 0) { alarm(g, SH, ORTHANC); yield* strike(g, SH, ORTHANC, 3, 4, true); }
    if (g.chr[SARUMAN] === ORTHANC && unitsAt(g, SH, ORTHANC) === 0) g.chr[SARUMAN] = GONE;
    const r = g.chr[GANDALF_WHITE]!;
    if (r !== FANGORN && !(r >= 0 && NAT[r] === ROHAN)) return;
    const next = yield* pick(FP, 'next_card', [-1, ...g.hands[FP].filter((c) => pileOf(c) === 0 && !cardProblem(g, FP, c))]);
    if (next >= 0) yield* playCard(g, FP, next);
  },
};
/** The Fellowship is on the road, not in a settlement of the Free Peoples (whoever holds it now). */
const inTheWild = (g: Game) => g.mordor >= 0 || HOME[g.region] !== FP;
const tracked = (g: Game) => g.mordor < 0 && g.progress >= 1;
const siegeAttacks = (g: Game, led: Led) => attacks(g, SH).filter((x) => x.from === x.to && isWith(x.army, led));
const longSiege = (led: Led, ready: (g: Game) => boolean): Effect => ({
  when: (g) => ready(g) && siegeAttacks(g, led).some((x) => g.ctrl[x.from] === FP),
  play: function* (g) {
    const x = (yield* choose<Attack>(g, 'card_army', siegeAttacks(g, led).filter((y) => g.ctrl[y.from] === FP), { ask: 'host', how: 'attack', side: SH, led, siege: true }))!;
    yield* battle(g, SH, x.from, x.to, x.army, { rounds: 3, muzzled: true });
  },
});
const nearby = (g: Game, side: Side, r: number): number[] => [r, ...ADJ[r]!].filter((x) => unitsAt(g, side, x) > 0);
/** Settlements a card names "different" ones of: choose one after another. */
function* inEach(g: Game, count: number, regions: readonly number[], n: number): Rules {
  const used: number[] = [];
  for (let k = 0; k < count; k++) {
    const r = yield* pickAny(SH, 'card_region', regions.filter((x) => !used.includes(x) && canRaise(g, SH, x)));
    if (r === undefined) return;
    raise(g, SH, n, 'regular', 2, r); used.push(r);
  }
}
const joinArmy = (n: number): Effect => ({
  when: (g) => atWar(g, n) && ALL.some((r) => unitsAt(g, SH, r) > 0),
  play: function* (g) { yield* raiseUnit(g, SH, n, yield* pick(SH, 'card_region', ALL.filter((r) => unitsAt(g, SH, r) > 0))); },
});
const elvesTo = (r: number, n = ELVES): Effect => ({ play: function* (g) { yield* raiseUnit(g, FP, n, r); yield* drawCards(g, FP, 1); } });
const helpers = (g: Game) => attacks(g, FP).filter((x) => x.from !== x.to && g.siege[x.to] && g.ctrl[x.to] === FP);
const woses = (g: Game): number[] => (canEnter(g, FP, MINAS_TIRITH) && !g.siege[MINAS_TIRITH] && g.ctrl[MINAS_TIRITH] === FP ? [MINAS_TIRITH] : ADJ[MINAS_TIRITH]!.filter((r) => canEnter(g, FP, r)));

const FREE_EFFECTS: Record<string, Effect> = {
  'Elven Cloaks': tileCard(0, 'fellowship'),
  'Elven Rope': tileCard(0, 'fellowship', 1),
  'Phial of Galadriel': tileCard(-2, 'fellowship'),
  'Sméagol Helps Nice Master': tileCard(-1, 'fellowship'),
  'Mithril Coat and Sting': onTheTable(),
  'Axe and Bow': onTheTable((g) => g.chr[GIMLI] === IN_FELLOWSHIP || g.chr[LEGOLAS] === IN_FELLOWSHIP),
  'Horn of Gondor': onTheTable((g) => g.chr[BOROMIR] === IN_FELLOWSHIP),
  'Wizard’s Staff': onTheTable((g) => g.chr[0] === IN_FELLOWSHIP),
  'Athelas': { play: function* (g) { corrupt(g, -(yield* rollDice(FP, 3, 'event')).filter((d) => d >= (g.guide === STRIDER ? 3 : 5)).length); } },
  'There is Another Way': {
    play: function* (g) {
      corrupt(g, -1);
      if (g.guide !== GOLLUM) return;
      if (g.hidden) { if (yield* pick(FP, 'card_option', [true, false])) yield* moveFellowship(g, false); } else { g.hidden = true; g.strove = true; }
    },
  },
  'I Will Go Alone': { when: (g) => companions(g).length > 0, play: function* (g) { yield* sendGroup(g, { extra: 1, inside: true, outside: false }); corrupt(g, -1); } },
  'Bilbo’s Song': { play: function* (g) { corrupt(g, g.guide === GOLLUM ? -2 : -1); } },
  'Mirror of Galadriel': {
    play: function* (g) {
      const i = g.dice[FP].indexOf('character');
      if (i >= 0) g.dice[FP][i] = 'will';
      if (g.mordor < 0 && g.region === LORIEN && unconquered(g, LORIEN)) corrupt(g, -1);
    },
  },
  'Challenge of the King': {
    when: (g) => { const r = kingAt(g); return r >= 0 && unitsAt(g, FP, r) > 0 && (NAT[r] === GONDOR || NAT[r] === ROHAN); },
    play: function* (g) {
      const drawn = [yield* pullTile(g), yield* pullTile(g), yield* pullTile(g)];
      const eyes = drawn.filter((i) => TILES[i]!.value === 'eye');
      for (const i of drawn) g.tile[i] = eyes.length < 3 && eyes.includes(i) ? REMOVED : IN_POOL;
      if (eyes.length === 3) g.chr[king(g)] = GONE;
    },
  },
  'Gwaihir the Windlord': { play: function* (g) { yield* sendGroup(g, { level: 4, inside: true, outside: true, intoSiege: true }); } },
  'We Prove the Swifter': { play: function* (g) { yield* sendGroup(g, { extra: 2, inside: true, outside: true, intoSiege: true }); } },
  'There and Back Again': {
    play: function* (g) {
      yield* sendGroup(g, { extra: 1, inside: true, outside: false });
      if (![GIMLI, LEGOLAS].some((i) => [DALE, EREBOR, WOODLAND].includes(g.chr[i]!))) return;
      activate(g, DWARVES); activate(g, NORTH);
      for (const n of [DWARVES, ELVES, NORTH]) advance(g, n);
    },
  },
  'The Eagles are Coming!': {
    when: (g) => eagleTargets(g).length > 0,
    play: function* (g) {
      const r = yield* pick(FP, 'card_region', eagleTargets(g)), i = SAURON * RN + r;
      const dead = (yield* rollDice(FP, Math.min(5, g.ldr[i]!), 'event')).filter((d) => d >= 5).length;
      g.ldr[i]! -= dead; g.resL[SAURON]! += dead;
      const home = SETTLEMENTS[SAURON]!.filter((x) => SET[x] === STRONGHOLD && unconquered(g, x));
      const to = g.ldr[i]! > 0 ? yield* pickAny(FP, 'card_region', home) : undefined;
      if (to !== undefined) { const k = g.ldr[i]!; g.ldr[i] = 0; g.ldr[SAURON * RN + to]! += k; }
    },
  },
  'The Ents Awake: Treebeard': ents,
  'The Ents Awake: Huorns': ents,
  'The Ents Awake: Entmoot': ents,
  'Dead Men of Dunharrow': {
    when: (g) => kingAt(g) >= 0 && NAT[kingAt(g)] === ROHAN,
    play: function* (g) {
      const from = kingAt(g), who = king(g), to = yield* pick(FP, 'card_region', [ERECH, LAMEDON, PELARGIR]);
      const party = [who];
      for (const i of abroad(g)) if (i !== who && g.chr[i] === from && (yield* pick(FP, 'card_option', [false, true], i))) party.push(i);
      placeCompanions(g, party, to);
      if (unitsAt(g, SH, to) > 0) {
        alarm(g, SH, to);
        yield* wound(g, SH, to, (yield* rollDice(FP, 1, 'event'))[0]!, true);
        if (unitsAt(g, SH, to) > 0) {
          const away = yield* pickAny(SH, 'retreat', retreats(g, SH, to));
          if (away !== undefined) retreat(g, SH, to, away); else yield* wound(g, SH, to, 99, true);
        }
      }
      const k = yield* pick(FP, 'card_option', Array.from({ length: Math.min(3, g.resR[GONDOR]!, 10 - unitsAt(g, FP, to)) + 1 }, (_, i) => i).reverse());
      if (k > 0) { g.resR[GONDOR]! -= k; g.reg[GONDOR * RN + to]! += k; arrive(g, FP, to); }
    },
  },
  'House of the Stewards': {
    when: (g) => g.chr[BOROMIR]! >= 0 && NAT[g.chr[BOROMIR]!] === GONDOR,
    play: function* (g) { yield* raiseUnit(g, FP, GONDOR, g.chr[BOROMIR]!); yield* drawCards(g, FP, 1, 1); },
  },
  'The Grey Company': {
    when: (g) => kingAt(g) >= 0 && unitsAt(g, FP, kingAt(g)) > 0,
    play: function* (g) {
      const r = kingAt(g), n = yield* pickAny(FP, 'card_nation', NATS[FP].filter((x) => g.reg[x * RN + r]! > 0 && g.resE[x]! > 0));
      if (n !== undefined) { g.reg[n * RN + r]!--; g.deadR[n]!++; g.resE[n]!--; g.eli[n * RN + r]!++; }
      yield* drawCards(g, FP, 1, 1);
    },
  },

  'The Last Battle': onTheTable((g) => couldStay(g, LAST_BATTLE, FP)),
  'A Power too Great': { play: function* (g) { advance(g, ELVES); } },
  'The Power of Tom Bombadil': { play: function* (g) { advance(g, NORTH); } },
  'Book of Mazarbul': {
    play: function* (g) { yield* moveCompanions(g); if (companionAt(g, EREBOR) || companionAt(g, ERED_LUIN)) { activate(g, DWARVES); g.pol[DWARVES] = 3; } },
  },
  'The Spirit of Mordor': {
    when: (g) => ALL.some((r) => NATS[SH].filter((n) => has(g, n, r)).length >= 2),
    play: function* (g) { yield* strike(g, SH, yield* pick(FP, 'card_region', ALL.filter((r) => NATS[SH].filter((n) => has(g, n, r)).length >= 2)), 5, 5); },
  },
  'Faramir’s Rangers': {
    when: (g) => [OSGILIATH, S_ITHILIEN, N_ITHILIEN].some((r) => unitsAt(g, SH, r) > 0) || unitsAt(g, FP, OSGILIATH) > 0,
    play: function* (g) {
      const r = yield* pickAny(FP, 'card_region', [OSGILIATH, S_ITHILIEN, N_ITHILIEN].filter((x) => unitsAt(g, SH, x) > 0));
      if (r !== undefined) yield* strike(g, SH, r, 3, 5);
      if (unitsAt(g, FP, OSGILIATH) > 0) yield* unitAndLeader(g, GONDOR, OSGILIATH);
    },
  },
  'Fear! Fire! Foes!': {
    play: function* (g) { yield* moveCompanions(g); if (companionAt(g, SHIRE) || companionAt(g, BREE)) { activate(g, NORTH); g.pol[NORTH] = 3; } },
  },
  'Wisdom of Elrond': { play: function* (g) { const n = yield* pick(FP, 'card_nation', NATS[FP]); activate(g, n); advance(g, n); } },
  'The Red Arrow': { when: (g) => g.act[GONDOR] === 1, play: function* (g) { advance(g, ROHAN); yield* unitAndLeader(g, ROHAN, EDORAS); } },
  'Help Unlooked For': {
    when: (g) => helpers(g).length > 0,
    play: function* (g) { const x = (yield* choose<Attack>(g, 'card_army', helpers(g), { ask: 'host', how: 'help', side: FP }))!; yield* battle(g, FP, x.from, x.to, x.army, { fewer: unitsAt(g, FP, x.to) }); },
  },
  'Paths of the Woses': {
    when: (g) => atWar(g, ROHAN) && ALL.some((r) => NAT[r] === ROHAN && unitsAt(g, FP, r) > 0) && woses(g).length > 0,
    play: function* (g) {
      const options: March[] = [];
      for (const from of ALL) if (NAT[from] === ROHAN && unitsAt(g, FP, from) > 0) for (const army of splits(able(armyAt(g, FP, from), (n) => atWar(g, n)))) {
        const all = armyAt(g, FP, from);
        if (stackUnits(army) === unitsAt(g, FP, from) && NATS[FP].some((n) => all.ldr[n]! > army.ldr[n]!)) continue;
        for (const to of woses(g)) if (unitsAt(g, FP, to) + stackUnits(army) <= 10) options.push({ from, to, army });
      }
      const m = yield* choose<March>(g, 'card_army', options, { ask: 'host', how: 'woses', side: FP });
      if (m) { moveStack(g, m.army, m.from, m.to); settle(g, m.from); arrive(g, FP, m.to); }
    },
  },
  'Through a Day and a Night': {
    when: (g) => abroad(g).some((i) => unitsAt(g, FP, g.chr[i]!) > 0),
    play: function* (g) {
      const t = yield* choose<Trek>(g, 'card_army', treks(g, FP, 2, () => true, (s) => s.chars.length > 0, () => true), { ask: 'host', how: 'trek', side: FP, steps: 2 });
      if (t) trek(g, FP, t);
    },
  },
  'Cirdan’s Ships': recruitCard(function* (g) {
    const r = yield* pick(FP, 'card_region', COAST.filter((x) => unitsAt(g, FP, x) > 0));
    yield* raiseUnit(g, FP, ELVES, r); yield* raiseUnit(g, FP, ELVES, r);
  }, (g) => atWar(g, ELVES) && COAST.some((x) => unitsAt(g, FP, x) > 0)),
  'Guards of the Citadel': recruitCard((g) => unitAndLeader(g, GONDOR, MINAS_TIRITH)),
  'Celeborn’s Galadhrim': elvesTo(LORIEN),
  'Riders of Théoden': recruitCard(function* (g) {
    const r = yield* pickAny(FP, 'card_region', ALL.filter((x) => (x === EDORAS || (NAT[x] === ROHAN && companionAt(g, x))) && canRaise(g, FP, x)));
    if (r !== undefined) yield* unitAndLeader(g, ROHAN, r);
  }),
  'Grimbeorn the Old, Son of Beorn': recruitCard((g) => unitAndLeader(g, NORTH, CARROCK)),
  'Imrahil of Dol Amroth': recruitCard((g) => unitAndLeader(g, GONDOR, DOL_AMROTH)),
  'King Brand’s Men': recruitCard(function* (g) { raise(g, FP, NORTH, 'regular', 2, DALE); yield* drawCards(g, FP, 1); }),
  'Swords in Eriador': recruitCard(function* (g) { yield* raiseUnit(g, FP, NORTH, SHIRE); yield* raiseUnit(g, FP, DWARVES, ERED_LUIN); yield* drawCards(g, FP, 1); }),
  'Kindred of Glorfindel': elvesTo(RIVENDELL),
  'Dain Ironfoot’s Guard': recruitCard((g) => unitAndLeader(g, DWARVES, EREBOR)),
  'Éomer, Son of Éomund': recruitCard(function* (g) {
    const r = yield* pickAny(FP, 'card_region', SETTLEMENTS[ROHAN]!.filter((x) => isFree(g, FP, x)));
    if (r !== undefined) yield* unitAndLeader(g, ROHAN, r);
  }),
  'Thranduil’s Archers': elvesTo(WOODLAND),
};
/** Armies with Nazgûl that have an army with a Companion in or next to their region. */
function eagleTargets(g: Game): number[] {
  return ALL.filter((r) => unitsAt(g, SH, r) > 0 && nazgulAt(g, r) > 0 && nearby(g, FP, r).some((x) => companionAt(g, x)));
}

const spellCasters = (g: Game) => ALL.filter((r) => unitsAt(g, SH, r) > 0 && (nazgulAt(g, r) > 0 || g.chr[WITCH_KING] === r) && nearby(g, FP, r).length > 0);
const gondorCoast = COAST.filter((r) => NAT[r] === GONDOR);
/** Which nations Stormcrow could trouble: at peace, with the Fellowship or a Companion inside their borders. */
const hosts = (g: Game) => NATS[FP].filter((n) => !atWar(g, n) && ((g.mordor < 0 && NAT[g.region] === n) || abroad(g).some((i) => NAT[g.chr[i]!] === n)));

const SHADOW_EFFECTS: Record<string, Effect> = {
  'Shelob’s Lair': tileCard('die', 'shadow'),
  'The Ring is Mine!': tileCard('eye', 'shadow'),
  'On, On They Went': tileCard(3, 'shadow'),
  'Give it to Uss!': tileCard(1, 'shadow'),
  'Orc Patrol': { when: inTheWild, play: function* (g) { yield* drawTile(g, 0, { skip: 'eyes_and_gifts' }); } },
  'Isildur’s Bane': { when: inTheWild, play: function* (g) { yield* drawTile(g, 0, { skip: 'eyes_and_gifts', bare: true }); } },
  'Foul Thing from the Deep': { when: inTheWild, play: function* (g) { yield* drawTile(g, 0, { skip: 'eyes_and_gifts', beast: true }); } },
  'Candles of Corpses': { when: inTheWild, play: function* (g) { corrupt(g, (yield* rollDice(SH, 3, 'event')).filter((d) => d >= (g.guide === GOLLUM ? 6 : 4)).length); } },
  'Nazgûl Search': { when: tracked, play: function* (g) { yield* moveNazgul(g); if (nazgulWithRing(g)) yield* reveal(g); } },
  'Cruel Weather': { when: tracked, play: function* (g) { g.region = yield* pick(SH, 'card_region', ADJ[g.region]!); } },
  'The Nazgûl Strike!': {
    when: tracked,
    play: function* (g) {
      yield* moveNazgul(g);
      if (!nazgulWithRing(g)) return;
      const table = g.table[FP].some((c) => pileOf(c) === 0);
      const how = yield* pick(SH, 'card_option', ['hunt', ...(table ? ['strip'] : [])]);
      if (how === 'strip') yield* stripCard(g, false); else yield* huntRoll(g);
    },
  },
  'Morgul Wound': { when: (g) => !g.hidden, play: function* (g) { corrupt(g, g.corruption <= 3 ? 2 : 1); } },
  'Lure of the Ring': {
    when: (g) => !g.hidden,
    play: function* (g) {
      if (g.guide === GOLLUM) return corrupt(g, 1);
      const who: number = yield { type: 'blind', why: 'companion', from: companions(g) };
      if (yield* pick(FP, 'card_option', [false, true], who)) yield* loseCompanion(g, who);
      else corrupt(g, CHARACTERS[who]!.level);
    },
  },
  'The Breaking of the Fellowship': {
    when: (g) => !g.hidden,
    play: function* (g) {
      if (g.guide === GOLLUM) return corrupt(g, 1);
      const t = TILES[yield* pullTile(g)]!;
      if (t.value === 'eye' || t.kind === 'fellowship') return;
      const k = t.value === 'die' ? (yield* rollDice(SH, 1, 'tile'))[0]! : t.value;
      for (let i = 0; i < k && companions(g).length; i++) {
        const who = yield* pick(FP, 'card_companions', companions(g));
        if (g.mordor >= 0) g.chr[who] = GONE; else placeCompanions(g, [who], g.region);
      }
      if (k > 0) yield* newGuide(g);
    },
  },
  'Worn with Sorrow and Toil': onTheTable(),
  'Flocks of Crebain': onTheTable(),
  'Balrog of Moria': onTheTable(),
  'The Lidless Eye': {
    play: function* (g) {
      for (let k = 0; k < 3; k++) {
        const die = yield* pick(SH, 'card_die', [null, ...new Set(g.dice[SH])]);
        if (!die) return;
        g.dice[SH].splice(g.dice[SH].indexOf(die), 1); g.huntSh++;
      }
    },
  },
  'Dreadful Spells': {
    when: (g) => spellCasters(g).length > 0,
    play: function* (g) {
      const x = yield* pick(SH, 'card_army', spellCasters(g).flatMap((from) => nearby(g, FP, from).map((to) => ({ from, to }))));
      yield* strike(g, FP, x.to, nazgulCount(armyAt(g, SH, x.from)), 5);
    },
  },
  'Grond, Hammer of the Underworld': longSiege('witchKing', (g) => g.chr[WITCH_KING]! >= 0),
  'The Palantír of Orthanc': onTheTable((g) => g.chr[SARUMAN]! >= 0),
  'Wormtongue': onTheTable((g) => g.chr[SARUMAN]! >= 0),
  'The Ringwraiths Are Abroad': { play: function* (g) { yield* moveNazgul(g); yield* moveOrAttack(g, 2, 'nazgul'); } },
  'The Black Captain Commands': {
    when: (g) => g.chr[WITCH_KING]! >= 0,
    play: function* (g) {
      const r = g.chr[WITCH_KING]!;
      const how = yield* pick(SH, 'card_option', ['move', ...(g.resL[SAURON]! > 0 && canRaise(g, SH, r) ? ['recruit'] : [])]);
      if (how === 'recruit') raise(g, SH, SAURON, 'leader', 2, r); else yield* moveNazgul(g);
      yield* moveOrAttack(g, 1, 'witchKing');
    },
  },

  'Return to Valinor': {
    when: (g) => SETTLEMENTS[ELVES]!.some((r) => strongholdOf(g, SH, r)),
    play: function* (g) {
      for (const r of SETTLEMENTS[ELVES]!) if (SET[r] === STRONGHOLD && !g.siege[r] && has(g, ELVES, r)) yield* strike(g, FP, r, g.reg[ELVES * RN + r]! + g.eli[ELVES * RN + r]!, 6);
    },
  },
  'The Fighting Uruk-hai': longSiege('isengard', (g) => g.chr[SARUMAN]! >= 0),
  'Denethor’s Folly': {
    when: (g) => besieged(g, FP, MINAS_TIRITH),
    play: function* (g) {
      const n = yield* pickAny(SH, 'card_nation', NATS[FP].filter((x) => g.ldr[x * RN + MINAS_TIRITH]! > 0));
      if (n !== undefined) { g.ldr[n * RN + MINAS_TIRITH]!--; g.deadL[n]!++; }
    },
  },
  'The Day Without Dawn': { when: allAtWar, play: function* (g) { g.dice[FP] = g.dice[FP].filter((d) => d !== 'will'); } },
  'Threats and Promises': onTheTable(),
  'Stormcrow': {
    when: (g) => hosts(g).length > 0,
    play: function* (g) {
      const n = yield* pick(SH, 'card_nation', hosts(g));
      if (g.pol[n]! > 0) g.pol[n]!--;
      const lose = yield* pickAny(FP, 'card_unit', ALL.flatMap((region) => (['reg', 'eli', 'ldr'] as const).filter((k) => g[k][n * RN + region]! > 0).map((figure) => ({ region, figure }))));
      if (!lose) return;
      g[lose.figure][n * RN + lose.region]!--;
      ({ reg: g.deadR, eli: g.deadE, ldr: g.deadL })[lose.figure][n]!++;
      settle(g, lose.region);
    },
  },
  'Shadows Gather': {
    play: function* (g) { const t = yield* choose<Trek>(g, 'card_army', gatherings(g, 3), { ask: 'host', how: 'trek', side: SH, steps: 3, gather: true }); if (t) trek(g, SH, t); },
  },
  'The Shadow Lengthens': {
    play: function* (g) {
      const used = new Set<number>();
      for (let k = 0; k < 2; k++) {
        const options = gatherings(g, 2).filter((x) => !used.has(x.from));
        if (!options.length) return;
        const t = yield* choose<Trek | null>(g, 'card_army', [null, ...options], { ask: 'host', how: 'trek', side: SH, steps: 2, gather: true, used: [...used] });
        if (!t) return;
        trek(g, SH, t); used.add(t.from); used.add(t.path[t.path.length - 1]!);
      }
    },
  },
  'The Shadow is Moving': { when: allAtWar, play: function* (g) { yield* moveArmies(g, SH, 4, null); } },
  'Corsairs of Umbar': {
    when: (g) => atWar(g, SOUTHRONS) && fleets(g).length > 0,
    play: function* (g) {
      const m = (yield* choose<March>(g, 'card_army', fleets(g), { ask: 'host', how: 'fleet', side: SH }))!;
      if (canEnter(g, SH, m.to)) {
        march(g, SH, [m]);
        // Joining a siege, the fleet attacks at once.
        if (besieged(g, FP, m.to)) { const a = able(armyAt(g, SH, m.to), (n) => atWar(g, n)); yield* battle(g, SH, m.to, m.to, a); }
      } else yield* battle(g, SH, m.from, m.to, m.army, { relentless: true });
    },
  },
  'Rage of the Dunlendings': {
    when: (g) => atWar(g, ISENGARD) && dunlandNeighbours(g).length > 0,
    play: function* (g) {
      const r = yield* pick(SH, 'card_region', dunlandNeighbours(g));
      if (raise(g, SH, ISENGARD, 'regular', 2, r) > 0) arrive(g, SH, r);
      const free = [N_DUNLAND, S_DUNLAND].filter((x) => x !== r && !besieged(g, SH, x));
      const there = () => free.reduce((t, x) => t + g.reg[ISENGARD * RN + x]! + g.eli[ISENGARD * RN + x]!, 0);
      const most = Math.min(4, there(), 10 - unitsAt(g, SH, r));
      let k = yield* pick(SH, 'card_option', Array.from({ length: most + 1 }, (_, i) => most - i));
      if (k > 0) {
        for (const kind of ['eli', 'reg'] as const) for (const x of free) while (k > 0 && g[kind][ISENGARD * RN + x]! > 0) { g[kind][ISENGARD * RN + x]!--; g[kind][ISENGARD * RN + r]!++; k--; }
        arrive(g, SH, r);
      }
      for (const x of free) settle(g, x);
    },
  },
  'Return of the Witch-king': {
    when: (g) => g.chr[WITCH_KING]! >= 0,
    play: function* (g) { g.chr[WITCH_KING] = ANGMAR; raise(g, SH, SAURON, 'elite', 1, ANGMAR); raise(g, SH, SAURON, 'regular', 2, ANGMAR); },
  },
  'Half-orcs and Goblin-men': joinArmy(ISENGARD),
  'Olog-hai': joinArmy(SAURON),
  'Hill-trolls': {
    when: (g) => atWar(g, SAURON) && ALL.some((r) => g.reg[SAURON * RN + r]! > 0),
    play: function* (g) {
      for (let k = 0; k < 2 && g.resE[SAURON]! > 0; k++) {
        const r = yield* pickAny(SH, 'card_region', ALL.filter((x) => g.reg[SAURON * RN + x]! > 0));
        if (r === undefined) return;
        g.reg[SAURON * RN + r]!--; g.resR[SAURON]!++; g.eli[SAURON * RN + r]!++; g.resE[SAURON]!--;
      }
    },
  },
  'A New Power is Rising': recruitCard(function* (g) {
    raise(g, SH, ISENGARD, 'regular', 2, N_DUNLAND); raise(g, SH, ISENGARD, 'regular', 2, S_DUNLAND);
    yield* raiseUnit(g, SH, ISENGARD, ORTHANC); yield* raiseUnit(g, SH, ISENGARD, ORTHANC);
  }, (g) => g.chr[SARUMAN]! >= 0),
  'Many Kings to the Service of Mordor': recruitCard((g) => inEach(g, 3, SETTLEMENTS[SOUTHRONS]!, SOUTHRONS)),
  'The King is Revealed': recruitCard(function* (g) { raise(g, SH, SAURON, 'regular', 5, MINAS_MORGUL); raise(g, SH, SAURON, 'leader', 1, MINAS_MORGUL); }, (g) => g.chr[ARAGORN]! >= 0),
  'Shadows on the Misty Mountains': recruitCard(function* (g) {
    const r = yield* pickAny(SH, 'card_region', [MOUNT_GRAM, MORIA].filter((x) => canRaise(g, SH, x)));
    if (r === undefined) return;
    yield* raiseUnit(g, SH, SAURON, r); yield* raiseUnit(g, SH, SAURON, r);
    raise(g, SH, SAURON, 'leader', 1, r);
  }),
  'Orcs Multiplying Again': recruitCard(function* (g) { raise(g, SH, SAURON, 'regular', 3, DOL_GULDUR); raise(g, SH, SAURON, 'regular', 3, GUNDABAD); }),
  'Horde From the East': recruitCard(function* (g) {
    const r = yield* pickAny(SH, 'card_region', EAST_EDGE.filter((x) => isFree(g, SH, x)));
    if (r !== undefined) raise(g, SH, SOUTHRONS, 'regular', 5, r);
  }, (g) => atWar(g, SOUTHRONS)),
  'Monsters Roused': recruitCard(function* (g) {
    for (const r of [ANGMAR, ETTENMOORS, WEATHER_HILLS]) raise(g, SH, SAURON, 'regular', 1, r);
    raise(g, SH, SAURON, 'elite', 1, TROLLSHAWS);
  }),
  'Musterings of Long-planned War': recruitCard(function* (g) { raise(g, SH, SOUTHRONS, 'regular', 5, GORGOROTH); raise(g, SH, SAURON, 'regular', 5, NURN); }, allAtWar),
  'Pits of Mordor': recruitCard((g) => inEach(g, 3, SETTLEMENTS[SAURON]!.filter((r) => SET[r] === STRONGHOLD), SAURON), (g) => atWar(g, SAURON)),
};
const gatherings = (g: Game, steps: number) => treks(g, SH, steps, () => true, () => true, (r) => unitsAt(g, SH, r) > 0 && !besieged(g, SH, r));
const dunlandNeighbours = (g: Game) => [...new Set([N_DUNLAND, S_DUNLAND].flatMap((r) => ADJ[r]!))].filter((r) => isFree(g, SH, r));
/** Armies that can sail from Umbar, and where to. */
function fleets(g: Game): March[] {
  if (unitsAt(g, SH, UMBAR) === 0 || besieged(g, SH, UMBAR)) return [];
  const out: March[] = [];
  for (const army of splits(able(armyAt(g, SH, UMBAR), (n) => atWar(g, n)))) for (const to of gondorCoast) {
    if (canEnter(g, SH, to)) { if (unitsAt(g, SH, to) + stackUnits(army) <= 10) out.push({ from: UMBAR, to, army }); } else out.push({ from: UMBAR, to, army });
  }
  return out;
}

const EFFECTS = [FREE_EFFECTS, SHADOW_EFFECTS] as const;
const effect = (side: Side, c: number): Effect => {
  const name = CARDS[side][c]!.name, e = EFFECTS[side][name];
  if (!e) throw new Error(`No effect for ${name}`);
  return e;
};

/** What a card waits for, by name: each part that is not there yet is told. Our own words. */
/** For a card with a single need: it is not met, or nobody would ask. */
const never = () => false;
type Need = readonly [met: (g: Game) => boolean, text: string];
const WHITE: Need = [(g) => g.chr[GANDALF_WHITE]! >= 0, 'Gandalf the White must be in play.'];
const TREES: readonly Need[] = [WHITE, [(g) => companionAt(g, FANGORN), 'A Companion must be in Fangorn.']];
const WILD: readonly Need[] = [[inTheWild, 'The Fellowship must not be in a settlement of the Free Peoples.']];
const TRACKED: readonly Need[] = [[(g) => g.mordor < 0, 'The Fellowship must not be in Mordor yet.'], [(g) => g.mordor >= 0 || g.progress >= 1, 'The Fellowship must have moved at least one step since it was last seen.']];
const SEEN: readonly Need[] = [[(g) => !g.hidden, 'The Fellowship must be Revealed.']];
const SARUMAN_IN: Need = [(g) => g.chr[SARUMAN]! >= 0, 'Saruman must be in play.'];
const WITCH_KING_IN: Need = [(g) => g.chr[WITCH_KING]! >= 0, 'The Witch-king must be in play.'];
const ALL_AT_WAR: readonly Need[] = [[allAtWar, 'All three Shadow nations must be At War.']];
const ISENGARD_WAR: Need = [(g) => atWar(g, ISENGARD), 'Isengard must be At War.'];
const SAURON_WAR: Need = [(g) => atWar(g, SAURON), 'Sauron must be At War.'];
const SOUTH_WAR: Need = [(g) => atWar(g, SOUTHRONS), 'The Southrons and Easterlings must be At War.'];
const ANY_SHADOW_ARMY: Need = [(g) => ALL.some((r) => unitsAt(g, SH, r) > 0), 'You need an army on the board.'];
const NEEDS: readonly [Record<string, readonly Need[]>, Record<string, readonly Need[]>] = [
  {
    'Axe and Bow': [[never, 'Gimli or Legolas must be in the Fellowship.']],
    'Horn of Gondor': [[never, 'Boromir must be in the Fellowship.']],
    'Wizard’s Staff': [[never, 'Gandalf the Grey must be in the Fellowship.']],
    'I Will Go Alone': [[never, 'A Companion must still be in the Fellowship.']],
    'Challenge of the King': [[never, 'Strider or Aragorn must be with an army in Gondor or Rohan.']],
    'The Eagles are Coming!': [[never, 'An army with a Companion must be in or next to the region of a Shadow army with Nazgûl.']],
    'The Ents Awake: Treebeard': TREES, 'The Ents Awake: Huorns': TREES, 'The Ents Awake: Entmoot': TREES,
    'Dead Men of Dunharrow': [[never, 'Strider or Aragorn must be in Rohan.']],
    'House of the Stewards': [[never, 'Boromir must be in Gondor, out of the Fellowship.']],
    'The Grey Company': [[never, 'Strider or Aragorn must be with an army.']],
    'The Last Battle': [[never, 'Aragorn must be with an army outside the nations of the Free Peoples.']],
    'The Spirit of Mordor': [[never, 'A Shadow army must hold units of two nations.']],
    'Faramir’s Rangers': [[never, 'A Shadow army must be in Osgiliath or Ithilien, or an army of yours in Osgiliath.']],
    'The Red Arrow': [[never, 'Gondor must be Active.']],
    'Help Unlooked For': [[never, 'A Stronghold of yours must be besieged, with an army of yours next to it that can attack.']],
    'Paths of the Woses': [[(g) => atWar(g, ROHAN), 'Rohan must be At War.'], [(g) => ALL.some((r) => NAT[r] === ROHAN && unitsAt(g, FP, r) > 0), 'You need an army in Rohan.'], [(g) => woses(g).length > 0, 'The way to Minas Tirith must be open.']],
    'Through a Day and a Night': [[never, 'A Companion must be with one of your armies.']],
    'Cirdan’s Ships': [[(g) => atWar(g, ELVES), 'The Elves must be At War.'], [(g) => COAST.some((x) => unitsAt(g, FP, x) > 0), 'You need an army on the coast.']],
  },
  {
    'Orc Patrol': WILD, 'Isildur’s Bane': WILD, 'Foul Thing from the Deep': WILD, 'Candles of Corpses': WILD,
    'Nazgûl Search': TRACKED, 'Cruel Weather': TRACKED, 'The Nazgûl Strike!': TRACKED,
    'Morgul Wound': SEEN, 'Lure of the Ring': SEEN, 'The Breaking of the Fellowship': SEEN,
    'Dreadful Spells': [[never, 'An army with Nazgûl or the Witch-king must be in or next to the region of a Free Peoples army.']],
    'Grond, Hammer of the Underworld': [WITCH_KING_IN, [(g) => siegeAttacks(g, 'witchKing').some((x) => g.ctrl[x.from] === FP), 'The Witch-king must be with an army besieging a Stronghold.']],
    'The Palantír of Orthanc': [SARUMAN_IN], 'Wormtongue': [SARUMAN_IN],
    'The Black Captain Commands': [WITCH_KING_IN],
    'Return to Valinor': [[never, 'You must hold a Stronghold of the Elves.']],
    'The Fighting Uruk-hai': [SARUMAN_IN, [(g) => siegeAttacks(g, 'isengard').some((x) => g.ctrl[x.from] === FP), 'Isengard units must be besieging a Stronghold, ready to attack.']],
    'Denethor’s Folly': [[never, 'Minas Tirith must be under siege.']],
    'The Day Without Dawn': ALL_AT_WAR, 'The Shadow is Moving': ALL_AT_WAR, 'Musterings of Long-planned War': ALL_AT_WAR,
    'Stormcrow': [[never, 'The Fellowship or a Companion must be in a Free Peoples nation that is not At War.']],
    'Corsairs of Umbar': [SOUTH_WAR, [(g) => fleets(g).length > 0, 'You need an army in Umbar that is free to sail.']],
    'Rage of the Dunlendings': [ISENGARD_WAR, [(g) => dunlandNeighbours(g).length > 0, 'You need a free region next to Dunland.']],
    'Return of the Witch-king': [WITCH_KING_IN],
    'Half-orcs and Goblin-men': [ISENGARD_WAR, ANY_SHADOW_ARMY], 'Olog-hai': [SAURON_WAR, ANY_SHADOW_ARMY],
    'Hill-trolls': [SAURON_WAR, [(g) => ALL.some((r) => g.reg[SAURON * RN + r]! > 0), 'You need a Regular of Sauron on the board.']],
    'A New Power is Rising': [SARUMAN_IN],
    'The King is Revealed': [[never, 'Aragorn must be in play.']],
    'Horde From the East': [SOUTH_WAR], 'Pits of Mordor': [SAURON_WAR],
  },
];

/** Why a card cannot be played as an event now, or null. */
export function cardProblem(g: Game, side: Side, c: number): string | null {
  const when = effect(side, c).when;
  return when && !when(g) ? (NEEDS[side][CARDS[side][c]!.name] ?? []).filter(([ok]) => !ok(g)).map(([, text]) => text).join(' ') : null;
}

/** Play a card from the hand as an event. */
export function* playCard(g: Game, side: Side, c: number): Rules {
  const i = g.hands[side].indexOf(c);
  if (i >= 0) g.hands[side].splice(i, 1);
  if (STAYS[side].includes(c)) g.table[side].push(c);
  yield* effect(side, c).play(g);
}
