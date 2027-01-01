// Battles, sieges and sorties (rulebook pages 28-32).

import { pick, pickAny, rollDice, type Rules } from './ask';
import {
  ADJ, CITY, DIST, FANGORN, FORT, FP, ISENGARD, MINAS_TIRITH, MORIA, N, NAT, NATS, ORTHANC, RN, ROHAN, SAURON, SET, SH, SOUTHRONS, STRONGHOLD,
  other, type Side,
} from './board';
import { BALROG, CARDS, DENETHORS_FOLLY, pileOf, type Combat } from './cardlist';
import { drawCards } from './hand';
import {
  ARAGORN, CHARACTERS, GANDALF, GANDALF_WHITE, GONE, MERRY, PIPPIN, STRIDER, WITCH_KING,
  activate, advance, armyAt, arrive, atWar, barred, besieged, copyStack, emptyStack, isFree, leadership, moveStack, nazgulLeadership, offTable, onTable,
  settle, stackLeaders, stackUnits, strength, trim, unitsAt, type Game, type Stack,
} from './state';

export interface Battle {
  attacker: Side; from: number; to: number;
  /** The attackers still standing. The defenders are always everyone in the region. */
  army: Stack;
  kind: 'field' | 'siege' | 'sortie';
  round: number;
  terms: Terms;
}
/** How one side's hits in a round came about, to be told at the table. */
export interface Tally {
  side: Side;
  /** When: the dice of the round, or a blow by a card before or after them. */
  part: 'round' | 'card';
  /** The lowest die that hits, on the roll and on the re-roll. */
  target: number; retarget: number;
  /** Why only a 6 hits, if that is so. */
  wall: 'siege' | 'fort' | null;
  /** Hits by where they came from; cards can also take some away. */
  sum: { from: 'roll' | 'reroll' | Combat; n: number }[];
}
/** Someone watching a real battle hears each tally. The computer's trial battles are not watched. */
export const watch: { tally: ((t: Tally) => void) | null } = { tally: null };

/** Special terms set by an Event card. */
export interface Terms {
  /** Rounds a siege battle lasts before Elites must be spent. */
  rounds?: number;
  /** No Free Peoples Combat card in the first round without a Companion. */
  muzzled?: boolean;
  /** The Shadow rolls this many dice fewer throughout. */
  fewer?: number;
  /** The attacker cannot stop, and must move in after winning. */
  relentless?: boolean;
}
export const defenders = (g: Game, b: Battle): Stack => armyAt(g, other(b.attacker), b.to);

/** One way to take a loss: a Regular dies, an Elite becomes a Regular, or an Elite dies (two hits). */
export interface Loss { nation: number; how: 'regular' | 'reduce' | 'elite' }

export function lossOptions(s: Stack, hits: number): Loss[] {
  const l: Loss[] = [];
  for (let n = 0; n < N; n++) {
    if (s.reg[n]! > 0) l.push({ nation: n, how: 'regular' });
    if (s.eli[n]! > 0) { l.push({ nation: n, how: 'reduce' }); if (hits >= 2) l.push({ nation: n, how: 'elite' }); }
  }
  return l;
}

/** Take one loss from the board (and from `army`, if given). Shadow figures return to the reinforcements. */
export function takeLoss(g: Game, r: number, loss: Loss, army?: Stack): void {
  const n = loss.nation, i = n * RN + r, free = n < 5;
  if (loss.how === 'regular') {
    g.reg[i]!--; (free ? g.deadR : g.resR)[n]!++; if (army) army.reg[n]!--;
    return;
  }
  g.eli[i]!--; if (army) army.eli[n]!--;
  if (loss.how === 'reduce') {
    // The Regular comes from earlier casualties if there are any, otherwise from the reinforcements.
    const from = free && g.deadR[n]! > 0 ? g.deadR : g.resR;
    if (from[n]! > 0) { from[n]!--; g.reg[i]!++; if (army) army.reg[n]!++; }
  }
  (free ? g.deadE : g.resE)[n]!++;
}

/** Leaders and characters die with the last unit of their army. */
export function loseLeaders(g: Game, side: Side, r: number, s: Stack): void {
  for (const n of NATS[side]) { g.ldr[n * RN + r]! -= s.ldr[n]!; (n === SAURON ? g.resL : g.deadL)[n]! += s.ldr[n]!; s.ldr[n] = 0; }
  for (const i of s.chars) g.chr[i] = GONE;
  s.chars = [];
}

/** A side takes hits, choosing its losses. */
export function* casualties(g: Game, side: Side, r: number, hits: number, army?: Stack): Rules {
  let left = hits;
  while (left > 0) {
    const options = lossOptions(army ?? armyAt(g, side, r), left);
    if (!options.length) break;
    const loss = yield* pick(side, 'casualty', options, { region: r, hits: left });
    takeLoss(g, r, loss, army);
    left -= loss.how === 'elite' ? 2 : 1;
  }
}

/** Why this attack is against the rules, or null if it is fine. */
export function attackProblem(g: Game, side: Side, from: number, to: number, army: Stack): string | null {
  const all = armyAt(g, side, from);
  const rest = emptyStack();
  for (let n = 0; n < N; n++) {
    rest.reg[n] = all.reg[n]! - army.reg[n]!; rest.eli[n] = all.eli[n]! - army.eli[n]!; rest.ldr[n] = all.ldr[n]! - army.ldr[n]!;
    if (Math.min(rest.reg[n]!, rest.eli[n]!, rest.ldr[n]!, army.reg[n]!, army.eli[n]!, army.ldr[n]!) < 0) return 'Those figures are not there.';
    if (!atWar(g, n) && (army.reg[n]! + army.eli[n]! > 0 || (n !== SAURON && army.ldr[n]! > 0))) return 'A nation that is not At War cannot attack.';
  }
  if (army.chars.some((i) => !all.chars.includes(i))) return 'That character is not there.';
  if (stackUnits(army) === 0) return 'An attack needs at least one unit.';
  if (stackUnits(rest) === 0 && (stackLeaders(rest) > 0 || army.chars.length < all.chars.length)) return 'A rearguard needs at least one unit.';
  if (side === SH && barred(g, to)) return 'A card on the table protects that region.';
  if (from === to) return g.siege[from] ? null : 'There is no siege here.';
  if (besieged(g, side, from)) return 'An army under siege can only attack the army around it.';
  if (!ADJ[from]!.includes(to)) return 'That region is not next to this one.';
  if (besieged(g, other(side), to)) return 'Only the army around the Stronghold can attack it.';
  return unitsAt(g, other(side), to) > 0 ? null : 'There is no enemy army there.';
}

/** Where a beaten army may go. */
export const retreats = (g: Game, side: Side, r: number): number[] => ADJ[r]!.filter((x) => isFree(g, side, x) && !(side === SH && barred(g, x)));

export function retreat(g: Game, side: Side, from: number, to: number): void {
  const s = armyAt(g, side, from);
  s.chars = s.chars.filter((i) => CHARACTERS[i]!.level > 0);
  moveStack(g, s, from, to);
  trim(g, side, to, 10);
  arrive(g, side, to);
  settle(g, from);
}

/** Why this part of the winners cannot move in, or null. Nobody at all is fine. */
export function advanceProblem(army: Stack, going: Stack): string | null {
  const units = stackUnits(going);
  let leaders = 0;
  for (let n = 0; n < N; n++) {
    if (going.reg[n]! > army.reg[n]! || going.eli[n]! > army.eli[n]! || going.ldr[n]! > army.ldr[n]! || Math.min(going.reg[n]!, going.eli[n]!, going.ldr[n]!) < 0) return 'Those figures are not there.';
    if (n !== SAURON) leaders += army.ldr[n]! - going.ldr[n]!;
  }
  for (const i of going.chars) { if (!army.chars.includes(i)) return 'That character is not there.'; if (CHARACTERS[i]!.level === 0) return `${CHARACTERS[i]!.name} cannot move.`; }
  if (units === 0) return stackLeaders(going) + going.chars.length > 0 ? 'Figures move in only with at least one unit.' : null;
  return units === stackUnits(army) && leaders > 0 ? 'Leaders cannot stay behind without units.' : null;
}
/** Ways to move into a region just won: everyone, nobody, or leave part behind. */
export function advanceOptions(army: Stack, leaveOne: boolean): Stack[] {
  const all = copyStack(army);
  const none = emptyStack();
  if (!leaveOne || stackUnits(army) < 2) return [all, none];
  const most = copyStack(army);
  const n = most.reg.findIndex((x) => x > 0);
  if (n >= 0) most.reg[n]!--; else most.eli[most.eli.findIndex((x) => x > 0)]!--;
  return [all, most, none];
}

/** An army that is attacked wakes and alarms its nations. */
export function alarm(g: Game, side: Side, r: number): void {
  for (const n of NATS[side]) if (g.reg[n * RN + r]! + g.eli[n * RN + r]! > 0) { activate(g, n, 'attacked', r); advance(g, n, 'attacked'); }
}

// ---- one round ---------------------------------------------------------------------------------------
const anyElite = (s: Stack) => s.eli.some((x) => x > 0);
const isCompanion = (i: number) => CHARACTERS[i]!.side === FP;

/** Can a side play this card as a Combat card now? */
export function combatFits(g: Game, b: Battle, side: Side, name: Combat, noNazgul: boolean): boolean {
  const mine = side === b.attacker ? b.army : defenders(g, b), here = b.to;
  const comps = mine.chars.filter(isCompanion), wraiths = noNazgul ? 0 : nazgulLeadership(mine);
  switch (name) {
    case 'It is a Gift': case 'One for the Dark Lord': return g.mordor < 0 && g.region === here;
    case 'Blade of Westernesse': return comps.includes(MERRY) || comps.includes(PIPPIN);
    case 'Mighty Attack': case 'Daring Defiance': case 'Brave Stand': return comps.length > 0;
    case 'Servant of the Secret Fire': return comps.includes(GANDALF) || comps.includes(GANDALF_WHITE);
    case 'Andúril': return comps.includes(STRIDER) || comps.includes(ARAGORN);
    case 'Heroic Death': case 'Fateful Strike': case 'Sudden Strike': return comps.length > 0 || stackLeaders(mine) > 0;
    case 'Ents’ Rage': case 'Huorn-dark': case 'Nameless Wood': return NAT[here] === ROHAN || here === FANGORN || here === ORTHANC;
    case 'Advantageous Position': return NAT[here]! >= 0 && NAT[here]! < 5;
    case 'Scouts': return side !== b.attacker && b.kind !== 'siege' && (canWithdraw(g, b) || retreats(g, side, here).length > 0);
    case 'Charge': case 'Valour': case 'We Come to Kill': return anyElite(mine);
    case 'Cruel as Death': return wraiths >= 2;
    case 'They are Terrible': case 'Dread and Despair': case 'Foul Stench': return wraiths >= 1;
    case 'Black Breath': case 'Words of Power': return nazgulLeadership(mine) > 0;
    case 'Durin’s Bane': return DIST[MORIA]![here]! <= 2;
    case 'Devilry of Orthanc': return b.kind === 'siege' && mine.reg[ISENGARD]! + mine.eli[ISENGARD]! > 0;
    case 'Mûmakil': return mine.eli[SOUTHRONS]! > 0;
    default: return true;
  }
}
/** Why a Combat card does not fit a battle. */
const COMPANION = 'A Companion must be in this battle.', LEADER = 'A Leader or Companion must be in this battle.', ELITE = 'You need an Elite in this battle.', TREES = 'The battle must be in Rohan, Fangorn or Orthanc.', WRAITH = 'Nazgûl must be in this battle.', RING = 'The Fellowship must be in this region.';
const COMBAT_NEEDS: Partial<Record<Combat, string>> = {
  'It is a Gift': RING, 'One for the Dark Lord': RING, 'Blade of Westernesse': 'Merry or Pippin must be in this battle.', 'Mighty Attack': COMPANION, 'Daring Defiance': COMPANION, 'Brave Stand': COMPANION,
  'Servant of the Secret Fire': 'Gandalf must be in this battle.', 'Andúril': 'Strider or Aragorn must be in this battle.', 'Heroic Death': LEADER, 'Fateful Strike': LEADER, 'Sudden Strike': LEADER,
  'Ents’ Rage': TREES, 'Huorn-dark': TREES, 'Nameless Wood': TREES, 'Advantageous Position': 'The battle must be inside a nation of the Free Peoples.', 'Scouts': 'You must be defending in the field, with somewhere to fall back to.',
  'Charge': ELITE, 'Valour': ELITE, 'We Come to Kill': ELITE, 'Cruel as Death': 'You need two Nazgûl Leadership in this battle.', 'They are Terrible': WRAITH, 'Dread and Despair': WRAITH, 'Foul Stench': WRAITH, 'Black Breath': WRAITH, 'Words of Power': WRAITH,
  'Durin’s Bane': 'The battle must be within two regions of Moria.', 'Devilry of Orthanc': 'Isengard units must be fighting in a siege.', 'Mûmakil': 'You need an Elite of the Southrons and Easterlings in this battle.',
};
export const combatProblem = (g: Game, b: Battle, side: Side, name: Combat): string | null => (combatFits(g, b, side, name, false) ? null : COMBAT_NEEDS[name] ?? 'It does not fit this battle.');
const canWithdraw = (g: Game, b: Battle) => b.kind === 'field' && SET[b.to] === STRONGHOLD && g.ctrl[b.to] === other(b.attacker);

/** Cards a side could play this round: from its hand, and the Balrog from the table. */
export function combatCards(g: Game, b: Battle, side: Side, noNazgul: boolean): number[] {
  if (side === FP) {
    if (b.to === MINAS_TIRITH && onTable(g, SH, DENETHORS_FOLLY)) return [];
    const mine = side === b.attacker ? b.army : defenders(g, b);
    if (b.terms.muzzled && b.round === 1 && !mine.chars.some(isCompanion)) return [];
  }
  const held = side === SH && onTable(g, SH, BALROG) ? [...g.hands[SH], BALROG] : g.hands[side];
  return held.filter((c) => combatFits(g, b, side, CARDS[side][c]!.combat, noNazgul));
}
function* playCombat(g: Game, b: Battle, side: Side, noNazgul: boolean, facing: number): Rules<number> {
  // The other player sees only the back of a card: which deck it came from (or -1 for none).
  const c = yield* pick<number>(side, 'combat_card', [-1, ...combatCards(g, b, side, noNazgul)], { battle: b, facing });
  if (c < 0) return c;
  const i = g.hands[side].indexOf(c);
  if (i >= 0) g.hands[side].splice(i, 1); else offTable(g, side, c);
  const mine = side === b.attacker ? b.army : defenders(g, b);
  if (side === SH && b.round === 1 && mine.chars.includes(WITCH_KING) && (yield* pick(SH, 'sorcerer', [true, false], c))) yield* drawCards(g, SH, pileOf(c));
  return c;
}

/** What one side brings to a round. */
interface Line { roll: number; reroll: number; most: number; fewer: number; given: number; silenced: number[]; robbed: number[]; noReroll: boolean }
const line = (): Line => ({ roll: 0, reroll: 0, most: 5, fewer: 0, given: 0, silenced: [], robbed: [], noReroll: false });

/** A blow by a card, apart from the dice of the round. */
const blow = (side: Side, card: Combat, target: number, n: number): void => watch.tally?.({ side, part: 'card', target, retarget: target, wall: null, sum: n ? [{ from: card, n }] : [] });

type Outcome = 'on' | 'over' | 'withdrawn';
function* fightRound(g: Game, b: Battle, noNazgul: boolean): Rules<Outcome> {
  const A = b.attacker, D = other(A);
  const stack = (s: Side) => (s === A ? b.army : defenders(g, b));
  const place = (s: Side) => (s === A ? b.from : b.to);
  const L: [Line, Line] = [line(), line()];
  if (noNazgul) L[FP].silenced.push(GANDALF_WHITE);
  const lead = (s: Side) => Math.max(0, leadership(g, stack(s), noNazgul, L[s].silenced) - L[s].given);
  const wraiths = () => (noNazgul ? 0 : nazgulLeadership(stack(SH)) - L[SH].given);
  const need = (s: Side) => (s === A && (b.kind === 'siege' || (b.round === 1 && b.kind === 'field' && (SET[b.to] === CITY || FORT[b.to]))) ? 6 : 5);
  /** Take hits; answers false when an army is gone. */
  const suffer = function* (s: Side, hits: number): Rules<boolean> {
    if (hits > 0) yield* casualties(g, s, place(s), hits, s === A ? b.army : undefined);
    const left = stack(s);
    if (stackUnits(left) > 0) return true;
    loseLeaders(g, s, place(s), left);
    return false;
  };
  const slayLeader = (s: Side, n: number) => {
    g.ldr[n * RN + place(s)]!--; (n === SAURON ? g.resL : g.deadL)[n]!++;
    if (s === A) b.army.ldr[n]!--;
  };
  const slayCharacter = (s: Side, i: number) => { g.chr[i] = GONE; if (s === A) b.army.chars = b.army.chars.filter((x) => x !== i); };

  // The cards: the attacker first, then the defender.
  const played: [number, number] = [-1, -1];
  played[A] = yield* playCombat(g, b, A, noNazgul, -1);
  played[D] = yield* playCombat(g, b, D, noNazgul, played[A] < 0 ? -1 : pileOf(played[A]));
  const name: [Combat | null, Combat | null] = [played[FP] < 0 ? null : CARDS[FP][played[FP]]!.combat, played[SH] < 0 ? null : CARDS[SH][played[SH]]!.combat];
  const hadCard = name[FP] !== null;
  for (const s of [D, A]) {
    if (s === FP && name[FP] === 'Daring Defiance') { L[FP].silenced.push(...stack(FP).chars.filter(isCompanion)); name[SH] = null; }
    if (s === SH && name[SH] === 'Swarm of Bats') { if (hadCard) name[FP] = null; else L[SH].reroll++; }
  }
  const [free, dark] = name;

  // Before the dice.
  if (dark === 'Words of Power') {
    const who = yield* pickAny(SH, 'silence', stack(FP).chars.filter(isCompanion), b);
    if (who !== undefined) { L[FP].silenced.push(who); L[FP].robbed.push(who); }
  }
  if (free === 'Scouts') {
    const away = yield* pick(FP, 'retreat', [...(canWithdraw(g, b) ? [-1] : []), ...retreats(g, FP, b.to)], b);
    if (away >= 0) retreat(g, FP, b.to, away);
    return 'withdrawn';
  }
  for (const s of [D, A]) {
    const c = name[s];
    const dice = c === 'Charge' ? stack(FP).eli.reduce((x, y) => x + y, 0) : c === 'Sudden Strike' ? lead(FP) : c === 'Durin’s Bane' ? 3 : 0;
    const target = c === 'Durin’s Bane' ? 4 : need(s);
    const hits = (yield* rollDice(s, Math.min(5, dice), 'combat_card')).filter((d) => d >= target).length;
    if (dice > 0) blow(s, c!, target, hits);
    if (hits > 0 && !(yield* suffer(other(s), hits))) return 'over';
  }

  // Changes to the dice.
  if (free === 'It is a Gift') { L[FP].roll++; L[FP].reroll++; }
  if (free === 'Servant of the Secret Fire' || free === 'Valour') L[FP].roll++;
  if (free === 'Ents’ Rage') L[FP].roll += 2;
  if (free === 'Huorn-dark') L[SH].most = 2;
  if (free === 'Daylight') L[SH].most = 3;
  if (free === 'Brave Stand') L[SH].fewer += stack(FP).chars.filter(isCompanion).length;
  if (free === 'Advantageous Position') L[SH].roll--;
  if (dark === 'One for the Dark Lord') { L[SH].roll++; L[SH].reroll++; }
  if (dark === 'Devilry of Orthanc' || dark === 'Mûmakil') L[SH].roll++;
  if (dark === 'Deadly Strife') for (const l of L) { l.roll += 2; l.reroll += 2; }
  if (dark === 'Desperate Battle') for (const l of L) { l.roll++; l.reroll++; }
  if (dark === 'Foul Stench' && wraiths() >= lead(FP)) L[FP].noReroll = true;
  if (dark === 'Cruel as Death' && wraiths() >= 2) { L[SH].given += 2; L[SH].roll++; }
  if (dark === 'Dread and Despair' && wraiths() >= 1) {
    const k = yield* pick(SH, 'forfeit', Array.from({ length: Math.min(4, wraiths()) }, (_, i) => i + 1), b);
    L[SH].given += k; L[FP].fewer += k;
  }
  if (dark === 'Relentless Assault') {
    const s = stack(SH), spare = Math.min(2, stackUnits(s) + s.eli.reduce((x, y) => x + y, 0) - 1);
    const k = yield* pick(SH, 'sacrifice', Array.from({ length: spare + 1 }, (_, i) => i), b);
    L[SH].roll += k;
    if (!(yield* suffer(SH, k))) return 'over';
  }
  L[SH].fewer += b.terms.fewer ?? 0;

  // The Combat roll, then the Leaders' re-roll.
  const hits: [number, number] = [0, 0], misses: [number, number] = [0, 0], again: [number, number] = [0, 0];
  const strikes = (s: Side, d: number, bonus: number) => d === 6 || (d !== 1 && d + bonus >= need(s));
  const sum: [Tally['sum'], Tally['sum']] = [[], []];
  /** Count hits for a side, and where they came from. */
  const score = (s: Side, from: Tally['sum'][number]['from'], n: number) => { if (n) sum[s].push({ from, n }); };
  let ones = 0;
  for (const s of [A, D]) {
    const n = Math.min(5, strength(stack(s), L[s].robbed), L[s].most);
    const count = L[s].fewer > 0 ? Math.max(1, n - L[s].fewer) : n;
    const dice = yield* rollDice(s, count, 'battle');
    hits[s] += dice.filter((d) => strikes(s, d, L[s].roll)).length;
    misses[s] = count - hits[s];
    score(s, 'roll', hits[s]);
    if (s === SH && free === 'Confusion') ones = dice.filter((d) => d === 1).length;
  }
  hits[FP] += ones; misses[SH] -= ones;
  score(FP, 'Confusion', ones);
  if (free === 'Mighty Attack' && misses[FP] > 0) {
    const who = yield* pickAny(FP, 'hero', stack(FP).chars.filter((i) => isCompanion(i) && !L[FP].silenced.includes(i)), b);
    if (who !== undefined) { L[FP].silenced.push(who); hits[FP]++; misses[FP]--; score(FP, 'Mighty Attack', 1); }
  }
  if (free === 'Andúril') {
    const who = stack(FP).chars.find((i) => (i === STRIDER || i === ARAGORN) && !L[FP].silenced.includes(i));
    if (who !== undefined && misses[FP] > 0) { const k = Math.min(misses[FP], who === ARAGORN ? 2 : 1); L[FP].silenced.push(who); hits[FP] += k; misses[FP] -= k; score(FP, 'Andúril', k); }
  }
  if (dark === 'They are Terrible' && wraiths() >= 1) { L[SH].given++; L[SH].reroll++; }
  for (const s of [A, D]) if (!L[s].noReroll) {
    again[s] = (yield* rollDice(s, Math.min(5, lead(s), misses[s]), 'reroll')).filter((d) => strikes(s, d, L[s].reroll)).length;
    score(s, 'reroll', again[s]);
  }
  const total: [number, number] = [hits[FP] + again[FP], hits[SH] + again[SH]];
  const more = total[FP] - ones > 0 ? (free === 'No Quarter' ? 1 : free === 'Nameless Wood' ? 2 : 0) : 0;
  if (more) { total[FP] += more; score(FP, free!, more); }
  if (dark === 'Mûmakil' && total[SH] > total[FP]) { total[SH]++; score(SH, dark, 1); }

  // Heroes fall, and hits are turned aside.
  for (const s of [D, A]) {
    if (s === SH) {
      if (dark !== 'Black Breath' || again[SH] < 1) continue;
      const enemy = stack(FP);
      const prey = [...NATS[FP].filter((n) => enemy.ldr[n]! > 0).map((n) => ({ leader: n })), ...enemy.chars.filter((i) => CHARACTERS[i]!.level <= again[SH]).map((i) => ({ character: i }))];
      const who = yield* pick<{ leader?: number; character?: number } | null>(SH, 'slay', [...prey, null], b);
      if (who?.leader !== undefined) slayLeader(FP, who.leader); else if (who?.character !== undefined) slayCharacter(FP, who.character);
      continue;
    }
    const enemy = stack(SH), minions = enemy.chars;
    if (free === 'Blade of Westernesse' && again[FP] > 0 && minions.length) {
      const who = yield* pick<{ character: number } | null>(FP, 'slay', [...minions.map((character) => ({ character })), null], b);
      if (who) { total[FP]--; score(FP, 'Blade of Westernesse', -1); slayCharacter(SH, who.character); }
    }
    if (free === 'Fateful Strike' && again[FP] > 0) {
      const prey: { leader?: number; character?: number }[] = [...(again[FP] > 1 ? minions.map((character) => ({ character })) : []), ...(enemy.ldr[SAURON]! > 0 ? [{ leader: SAURON }] : [])];
      const who = yield* pickAny(FP, 'slay', prey, b);
      if (who?.character !== undefined) slayCharacter(SH, who.character); else if (who) slayLeader(SH, SAURON);
    }
    if (free === 'Shield-wall' && total[SH] >= 2) { total[SH]--; score(SH, 'Shield-wall', -1); }
    const before = total[SH];
    if (free === 'Heroic Death' && total[SH] > 0) {
      const mine = stack(FP);
      const who = yield* pick<{ leader?: number; character?: number } | null>(FP, 'heroic_death',
        [null, ...NATS[FP].filter((n) => mine.ldr[n]! > 0).map((leader) => ({ leader })), ...mine.chars.map((character) => ({ character }))], { battle: b, hits: total[SH] });
      if (who?.leader !== undefined) { slayLeader(FP, who.leader); total[SH]--; }
      else if (who?.character !== undefined) { slayCharacter(FP, who.character); total[SH] = Math.max(0, total[SH] - CHARACTERS[who.character]!.level); }
    }
    score(SH, 'Heroic Death', total[SH] - before);
  }
  if (watch.tally) for (const s of [A, D]) {
    const lowest = (bonus: number) => [2, 3, 4, 5, 6].find((d) => strikes(s, d, bonus))!;
    watch.tally({ side: s, part: 'round', target: lowest(L[s].roll), retarget: lowest(L[s].reroll), wall: need(s) < 6 ? null : b.kind === 'siege' ? 'siege' : 'fort', sum: sum[s] });
  }
  const standA = yield* suffer(A, total[D]);
  const standD = yield* suffer(D, total[A]);
  if (!standA || !standD) return 'over';

  // Afterwards, the last blows of the Shadow.
  let blows = 0;
  if (dark === 'We Come to Kill') blows = (yield* rollDice(SH, Math.min(5, stack(SH).eli.reduce((x, y) => x + y, 0)), 'combat_card')).filter((d) => d >= 5).length;
  if (dark === 'We Come to Kill') blow(SH, dark, 5, blows);
  if (dark === 'Great Host' && stackUnits(stack(SH)) >= 2 * stackUnits(stack(FP))) { blows = 1; blow(SH, dark, 7, 1); }
  if (dark === 'Onslaught') {
    const s = stack(SH), spare = Math.min(4, stackUnits(s) + s.eli.reduce((x, y) => x + y, 0) - 1);
    const k = yield* pick(SH, 'sacrifice', Array.from({ length: spare + 1 }, (_, i) => i), b);
    if (!(yield* suffer(SH, k))) return 'over';
    blows = (yield* rollDice(SH, k, 'combat_card')).filter((d) => d >= 4).length;
    if (k > 0) blow(SH, dark, 4, blows);
  }
  return (yield* suffer(FP, blows)) ? 'on' : 'over';
}

/** Fight a whole battle. The attack must already be legal. */
export function* battle(g: Game, attacker: Side, from: number, to: number, attacking: Stack, terms: Terms = {}): Rules<Battle> {
  const defender = other(attacker);
  const b: Battle = {
    attacker, from, to, army: copyStack(attacking), round: 0, terms,
    kind: from !== to ? 'field' : g.ctrl[from] === attacker ? 'sortie' : 'siege',
  };
  alarm(g, defender, to);

  // Gandalf the White can give up his Leadership to cancel that of the Nazgûl.
  let noNazgul = false;
  const start = defenders(g, b);
  const white = attacker === FP ? b.army : start, dark = attacker === FP ? start : b.army;
  if (white.chars.includes(GANDALF_WHITE) && nazgulLeadership(dark) > 0) noNazgul = yield* pick(FP, 'white_rider', [true, false], b);

  let open = false; // the region has been left to the attacker
  for (;;) {
    b.round++;
    if (canWithdraw(g, b) && (yield* pick(defender, 'into_siege', [true, false], b))) { open = true; break; }
    const outcome = yield* fightRound(g, b, noNazgul);
    if (outcome === 'withdrawn') { open = true; break; }
    if (outcome === 'over') { open = stackUnits(b.army) > 0; break; }

    if (b.kind === 'siege') {
      if (b.round < (terms.rounds ?? 1)) continue;
      const elites: (Loss | null)[] = [null];
      for (const n of NATS[attacker]) if (b.army.eli[n]! > 0) elites.push({ nation: n, how: 'reduce' });
      const price = yield* pick(attacker, 'press_on', elites, b);
      if (!price) break;
      takeLoss(g, from, price, b.army);
      if (stackUnits(b.army) === 0) { loseLeaders(g, attacker, from, b.army); break; }
      continue;
    }
    if (!terms.relentless && !(yield* pick(attacker, 'press_on', [true, false], b))) break;
    const away = yield* pick(defender, 'retreat', [-1, ...retreats(g, defender, to)], b);
    if (away >= 0) { retreat(g, defender, to, away); open = true; break; }
  }

  // Free Peoples Leaders or an empty siege line may be left over at either end.
  settle(g, to);
  if (from !== to) settle(g, from);
  if (open && b.kind === 'field' && stackUnits(b.army) > 0) {
    // Saruman can fight from Orthanc, but never leaves it.
    const free = copyStack(b.army); free.chars = free.chars.filter((i) => CHARACTERS[i]!.level > 0);
    const going = terms.relentless ? free : yield* pick(attacker, 'advance', advanceOptions(free, true), b);
    const wrong = advanceProblem(b.army, going);
    if (wrong) throw new Error(wrong);
    if (stackUnits(going) > 0) {
      moveStack(g, going, from, to);
      trim(g, attacker, to, 10);
      settle(g, from);
      arrive(g, attacker, to);
    }
  }
  return b;
}
