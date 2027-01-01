// Says what happened in plain words, and what to change on the real board.

import { NATIONS, NATION_NAME, REGION_IDS, type Nation } from '../regions';
import type { Figures } from '../setup';
import type { Act, Choice } from './actions';
import type { Battle, Tally } from './battle';
import { FEATURES, MINDS, features, pack, type Feature } from './bot';
import { FP, HOME, N, NATS, RN, SAURON, SH, VP, regionName, type Side } from './board';
import { CARDS, addsTile, pileOf } from './cardlist';
import { GOLLUM } from './hunt';
import { ARAGORN, CHARACTERS, CN, GANDALF, GANDALF_WHITE, GONE, IN_FELLOWSHIP, STRIDER, TILES, WAITING, WITCH_KING, stackUnits, victoryPoints, type Face, type Game, type Stack } from './state';
import type { News } from './table';


export const FACE_NAME: Record<Face, string> = {
  character: 'Character', army: 'Army', muster: 'Muster', event: 'Event', muster_army: 'Muster/Army', will: 'Will of the West', eye: 'Eye',
};
export const who = (i: number): string => (i === GOLLUM ? 'Gollum' : CHARACTERS[i]!.name);
export const nationName = (n: number): string => NATION_NAME[NATIONS[n]!];
/** A name in the middle of a sentence: "the Witch-king". */
const name = (i: number): string => who(i).replace(/^The /, 'the ');
const list = (l: readonly string[]): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const count = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

// ---- armies, the way the map draws them ----------------------------------------------------------------
export type Army = Partial<Record<Nation, Figures>>;
export const armyOf = (s: Stack): Army => Object.fromEntries(NATIONS.flatMap((name, n) =>
  (s.reg[n]! + s.eli[n]! + s.ldr[n]! > 0 ? [[name, { regular: s.reg[n]!, elite: s.eli[n]!, leader: s.ldr[n]! }]] : [])));
export function standing(g: Game, side: Side, r: number): Army {
  const a: Army = {};
  for (const n of NATS[side]) { const i = n * RN + r; if (g.reg[i]! + g.eli[i]! + g.ldr[i]! > 0) a[NATIONS[n]!] = { regular: g.reg[i]!, elite: g.eli[i]!, leader: g.ldr[i]! }; }
  return a;
}
export const peopleAt = (g: Game, side: Side, r: number): number[] => CHARACTERS.flatMap((c, i) => (c.side === side && g.chr[i] === r ? [i] : []));
export const stackText = (s: Stack): string => {
  const total = (l: readonly number[]) => l.reduce((a, b) => a + b, 0), nazgul = s.ldr[6]!, leaders = total(s.ldr) - nazgul;
  return list([
    ...(total(s.reg) ? [count(total(s.reg), 'Regular')] : []), ...(total(s.eli) ? [count(total(s.eli), 'Elite')] : []),
    ...(leaders ? [count(leaders, 'Leader')] : []), ...(nazgul ? [count(nazgul, 'Nazgûl', 'Nazgûl')] : []), ...s.chars.map(name),
  ]);
};

// ---- an action --------------------------------------------------------------------------------------------
export interface Told { title: string; lines: string[]; from: number[]; to: number[]; arrows: [number, number][] }
export function describeAct(side: Side, act: Act): Told {
  const t = (title: string, lines: string[] = [], to: number[] = [], from: number[] = [], arrows: [number, number][] = []): Told => ({ title, lines, from, to, arrows });
  switch (act.a) {
    case 'skip': return t('Sets a die aside', ['Nothing useful to do with it.']);
    case 'walk': return t('The Fellowship moves', ['One step along the Fellowship Track.']);
    case 'hide': return t('The Fellowship hides', ['Turn the Progress counter to its Hidden side.']);
    case 'separate': return t(`${list(act.chars.map(name))} ${act.chars.length > 1 ? 'leave' : 'leaves'} the Fellowship`, act.to >= 0 ? [`To ${regionName(act.to)}.`] : [], act.to >= 0 ? [act.to] : []);
    case 'companions': return t('Companions travel', act.groups.map((x) => `${list(x.chars.map(who))} to ${regionName(x.to)}.`), act.groups.map((x) => x.to));
    case 'minions': return t('The Nazgûl fly', [
      ...act.nazgul.map((m) => `${count(m.count, 'Nazgûl', 'Nazgûl')} from ${regionName(m.from)} to ${regionName(m.to)}.`),
      ...(act.witchKing !== undefined ? [`The Witch-king to ${regionName(act.witchKing)}.`] : []), ...(act.mouth !== undefined ? [`The Mouth of Sauron to ${regionName(act.mouth)}.`] : []),
    ], [...act.nazgul.map((m) => m.to), ...(act.witchKing !== undefined ? [act.witchKing] : []), ...(act.mouth !== undefined ? [act.mouth] : [])], act.nazgul.map((m) => m.from), act.nazgul.map((m) => [m.from, m.to]));
    case 'march': return t(act.moves.length > 1 ? 'Moves two armies' : 'Moves an army', act.moves.map((m) => `${stackText(m.army)} from ${regionName(m.from)} to ${regionName(m.to)}.`),
      act.moves.map((m) => m.to), act.moves.map((m) => m.from), act.moves.map((m) => [m.from, m.to]));
    case 'attack': return act.from === act.to
      ? t(`Battle at ${regionName(act.to)}`, [`${stackText(act.army)} ${side === SH ? 'attack' : 'fight'} ${side === SH ? 'the Stronghold' : 'the army around them'}.`], [act.to])
      : t(`Attacks ${regionName(act.to)}`, [`${stackText(act.army)} from ${regionName(act.from)}.`], [act.to], [act.from], [[act.from, act.to]]);
    case 'diplomacy': return t(`${nationName(act.nation)}: a step towards war`, ['Only its counter on the Political Track moves. Nothing changes on the map.']);
    case 'recruit': return t('Brings in new figures', act.list.map((x) => `${x.figure === 'leader' ? (x.nation === 6 ? 'A Nazgûl' : `A ${nationName(x.nation)} Leader`) : `${x.figure === 'elite' ? 'An' : 'A'} ${x.figure === 'elite' ? 'Elite' : 'Regular'} (${nationName(x.nation)})`} in ${regionName(x.region)}.`), act.list.map((x) => x.region));
    case 'minion': return t(`${who(act.who)} appears`, [`In ${regionName(act.region)}. One more Shadow die from next turn.`, ...(act.who === WITCH_KING ? ['His coming alarms everyone: all nations of the Free Peoples become Active.'] : [])], [act.region]);
    case 'voice': return t('Saruman raises Isengard', [act.elites ? 'Two Regulars in Orthanc become Elites.' : 'One Regular in each Isengard settlement.']);
    case 'draw': return t('Draws an Event card', [act.pile === 0 ? 'Character deck.' : 'Strategy deck.']);
    case 'card': { const c = CARDS[side][act.card]!; return t(c.name, [c.does, ...(addsTile(act.card) ? ['Nothing changes on the board. The app keeps this tile, and it can be drawn only once the Fellowship is in Mordor.'] : [])]); }
    case 'dispel': return t(`Removes ${CARDS[side === SH ? FP : SH][act.card]!.name}`, ['Take that card off the table.']);
    case 'gandalf': return t('Gandalf the White returns', [`In ${regionName(act.region)}. One more die from next turn.`], [act.region]);
    case 'aragorn': return t('Aragorn is crowned', ['He takes Strider’s place. One more die from next turn.']);
    case 'envoy': return t(`${who(act.who)} rouses the people`, ['That nation moves a step towards war.']);
  }
}
export const describeChoice = (side: Side, c: Choice): Told =>
  c.do === 'pass' ? { title: 'Passes', lines: [], from: [], to: [], arrows: [] }
    : c.do === 'ring' ? { title: 'Uses an Elven Ring', lines: [`${FACE_NAME[c.die]} becomes ${FACE_NAME[c.to]}.`], from: [], to: [], arrows: [] }
      : describeAct(side, c.act);

/** The title of your own action, told to you. */
export const yours = (title: string): string => {
  const [first, ...rest] = title.split(' '), verb = ({ Moves: 'move', Attacks: 'attack', Brings: 'bring', Draws: 'draw', Removes: 'remove', Sets: 'set', Uses: 'use' } as Record<string, string>)[first!];
  return verb ? `You ${[verb, ...rest].join(' ')}` : title;
};

const WHY_DARK: Partial<Record<Feature, string>> = {
  race: 'It wants to stop the Ring-bearers in time.', revealed: 'It wants the Fellowship in the open.', stalker: 'It is hunting the Ring-bearers.', huntDice: 'It is hunting the Ring-bearers.',
  vp: 'It is conquering your lands.', threat: 'It is closing in on your cities.', grip: 'It is about to strike.', siege: 'It wants a siege.',
  freeVp: 'It wants its own lands back.', freeThreat: 'It is guarding its Strongholds.', freeGrip: 'It is guarding its Strongholds.',
  shadowRegular: 'It is building up its armies.', shadowElite: 'It is building up its armies.', nazgul: 'It wants more Nazgûl.',
  freeRegular: 'It is wearing down your armies.', freeElite: 'It is wearing down your armies.', freeLeader: 'It is wearing down your armies.',
  isengard: 'It is getting ready for war.', sauron: 'It is getting ready for war.', southrons: 'It is getting ready for war.', shadowWar: 'It is getting ready for war.',
  saruman: 'It gains another die.', witchKing: 'It gains another die.', mouth: 'It gains another die.', shadowHand: 'It wants more choices.', shadowTable: 'A threat for later.', shadowTiles: 'It is making Mordor more dangerous.',
  freeTable: 'Your card was in its way.',
};
/** The same for the Free Peoples, when the app suggests a move. */
const WHY_FREE: Partial<Record<Feature, string>> = {
  race: 'It helps the Ring-bearers in their race.', revealed: 'The Fellowship is safer when it is Hidden.', stalker: 'It gets the Nazgûl away from the Ring-bearers.',
  vp: 'It saves your cities and Strongholds.', threat: 'It guards your cities and Strongholds.', grip: 'It protects a place in danger.', siege: 'It helps a Stronghold under siege.',
  freeVp: 'It takes ground from the Shadow.', freeThreat: 'It puts pressure on the Shadow.', freeGrip: 'It is close to striking a Shadow Stronghold.',
  shadowRegular: 'It wears down the Shadow’s armies.', shadowElite: 'It wears down the Shadow’s armies.', nazgul: 'It wears down the Nazgûl.',
  freeRegular: 'It strengthens your armies.', freeElite: 'It strengthens your armies.', freeLeader: 'It strengthens your armies.',
  freeSteps: 'It brings a nation closer to war.', freeActive: 'It wakes a nation.', freeWar: 'A nation At War can fight and grow.',
  aragorn: 'It gives you another die every turn.', gandalfWhite: 'It gives you another die every turn.', freeHand: 'It gives you another card.', shadowTable: 'That card is hurting you.',
};
/** Advice to a person who plays the Shadow. */
const HELP_DARK: Partial<Record<Feature, string>> = {
  race: 'It helps to stop the Ring-bearers in time.', revealed: 'A revealed Fellowship cannot move.', stalker: 'Nazgûl near the Ring-bearers help the Hunt.', huntDice: 'It makes the Hunt more dangerous.',
  vp: 'It takes ground from the Free Peoples.', threat: 'It brings your armies closer to their cities.', grip: 'It gets you ready to strike.', siege: 'It begins a siege.',
  freeVp: 'It wins back your own land.', freeThreat: 'It guards your Strongholds.', freeGrip: 'It protects a Stronghold in danger.',
  shadowRegular: 'It builds up your armies.', shadowElite: 'It builds up your armies.', nazgul: 'It gives you more Nazgûl.', freeRegular: 'It wears down their armies for good.', freeElite: 'It wears down their armies for good.', freeLeader: 'It wears down their armies for good.',
  isengard: 'It gets Isengard ready for war.', sauron: 'It gets Sauron ready for war.', southrons: 'It gets the Southrons ready for war.', shadowWar: 'It gets a nation ready for war.',
  saruman: 'It gives you another die every turn.', witchKing: 'It gives you another die every turn.', mouth: 'It gives you another die every turn.', shadowHand: 'It gives you another card.', shadowTable: 'A threat for later.', shadowTiles: 'It makes Mordor more dangerous.', freeTable: 'That card is in your way.',
};
/** What the Free Peoples were after, told to a person who plays the Shadow. */
const RIVAL_FREE: Partial<Record<Feature, string>> = {
  race: 'They want to win the race to Mount Doom.', revealed: 'They want the Fellowship out of sight.', stalker: 'They want your Nazgûl away from the Ring-bearers.',
  vp: 'They are saving their lands.', threat: 'They are guarding their cities.', grip: 'They are protecting a place in danger.', siege: 'They want to break a siege.',
  freeVp: 'They are taking your lands.', freeThreat: 'They are closing in on your Strongholds.', freeGrip: 'They are about to strike.',
  shadowRegular: 'They are wearing down your armies.', shadowElite: 'They are wearing down your armies.', nazgul: 'They are hunting your Nazgûl.',
  freeRegular: 'They are building up their armies.', freeElite: 'They are building up their armies.', freeLeader: 'They are building up their armies.',
  freeSteps: 'They are getting ready for war.', freeActive: 'They are waking a nation.', freeWar: 'They are getting ready for war.',
  aragorn: 'They gain another die.', gandalfWhite: 'They gain another die.', freeHand: 'They want more choices.', shadowTable: 'Your card was in their way.', freeTiles: 'They are getting ready for Mordor.',
};
/** The main thing a side gained from what it did, told to the person playing `me`: advice, or a rival's reason. */
export function reason(from: Game, to: Game, side: Side = SH, me: Side = FP): string | null {
  const WHY = side === me ? (side === SH ? HELP_DARK : WHY_FREE) : side === SH ? WHY_DARK : RIVAL_FREE, sign = side === SH ? 1 : -1;
  const w = pack(MINDS[side].weights).map((x) => x * sign), h = MINDS[side].habits, a = features(from, h).slice(), b = features(to, h);
  // Nearly everything helps in the race, so name that only when there is nothing plainer to say.
  let best = 0.4, at = -1;
  for (let i = 1; i < w.length; i++) { const gain = (b[i]! - a[i]!) * w[i]!; if (gain > best && WHY[FEATURES[i]!]) { best = gain; at = i; } }
  if (at < 0 && (b[0]! - a[0]!) * w[0]! > 0.4) at = 0;
  return at < 0 ? null : WHY[FEATURES[at]!]!;
}

// ---- what to change on the board -------------------------------------------------------------------------------
export type Change =
  /** Who stands in a region now. `off` and `on`: the figures to take away and to add. `later`: another line still changes it.
   *  Older histories say who stood there before (`was`) instead. */
  | { c: 'region'; region: number; free: Army; shadow: Army; people: number[]; was?: Standing; off?: Army; on?: Army; notes?: string[]; later?: boolean }
  /** Figures that go from one region to another, and who stands in those regions after it. */
  | { c: 'move'; from: number; to: number; army: Army; people: number[]; after: (Standing & { region: number })[] }
  | { c: 'say'; icon: 'war' | 'flag' | 'ring' | 'person' | 'card' | 'eye'; text: string; region?: number; track?: TrackStep };
export interface Standing { free: Army; shadow: Army; people: number[] }
/** A move somebody made. Without `army`: whoever went that way. */
export interface Went { side: Side; from: number; to: number; army?: Stack }
/** A counter on the Political Track: its box before and after, 0 at the top and 3 At War. */
export interface TrackStep { nation: number; from: number; to: number; active: boolean }

const BOX = ['the top box', 'the second box', 'the third box', 'At War'];
/** "From the top box to the second box." */
export const stepText = (x: TrackStep): string => `From ${BOX[x.from]} to ${BOX[x.to]}.`;
/** The moves in an action: those of the action itself, and those a card or a battle brought along. */
export function movesOf(choice: Choice | null, news: readonly News[]): Went[] {
  const out: Went[] = [], act = choice?.do === 'die' ? choice.act : null;
  const fly = (l: readonly { from: number; to: number; count: number }[]) => out.push(...l.map((m): Went => ({ side: SH, from: m.from, to: m.to, army: { reg: [], eli: [], ldr: [0, 0, 0, 0, 0, 0, m.count, 0], chars: [] } })));
  // An army belongs to one side, and its nations say which.
  const sideOf = (s: Stack): Side => (NATS[FP].some((n) => (s.reg[n] ?? 0) + (s.eli[n] ?? 0) + (s.ldr[n] ?? 0) > 0) ? FP : SH);
  if (act?.a === 'march') out.push(...act.moves.map((m): Went => ({ side: sideOf(m.army), ...m })));
  if (act?.a === 'minions') fly(act.nazgul);
  for (const x of news) if (x.n === 'pick' && x.a !== null && x.a !== -1) {
    const { q, a } = x, b = q.about as Battle, other_ = q.side === FP ? SH : FP;
    if (q.why === 'card_army') { const m = a as { from: number; to?: number; path?: number[]; army?: Stack }, to = m.path?.[m.path.length - 1] ?? m.to; if (m.army && to !== undefined && to !== m.from) out.push({ side: q.side, from: m.from, to, army: m.army }); }
    else if (q.why === 'card_nazgul') fly((a as { nazgul: { from: number; to: number; count: number }[] }).nazgul);
    else if (q.why === 'advance' && b.from !== b.to) out.push({ side: q.side, from: b.from, to: b.to, army: a as Stack });
    else if (q.why === 'retreat') out.push({ side: q.side, from: b.to, to: a as number }, { side: other_, from: b.from, to: b.to });
  }
  return out;
}
const FIG = [['reg', 'regular'], ['eli', 'elite'], ['ldr', 'leader']] as const;
/** Figures that changed region, and figures that came or went, as few things to do by hand as possible. */
function figures(a: Game, b: Game, known: readonly Went[], me: Side): Change[] {
  type Counts = Record<number, [number, number, number]>;
  const moves = new Map<string, { from: number; to: number; army: Army; people: number[] }>(), off: Record<number, Counts> = {}, on: Record<number, Counts> = {};
  const go = (from: number, to: number) => { const k = `${from}>${to}`; if (!moves.has(k)) moves.set(k, { from, to, army: {}, people: [] }); return moves.get(k)!; };
  for (let n = 0; n < N; n++) FIG.forEach(([pile, as], f) => {
    const d = Array.from({ length: RN }, (_, r) => b[pile][n * RN + r]! - a[pile][n * RN + r]!), side: Side = NATS[FP].includes(n) ? FP : SH;
    const move = (from: number, to: number, most = Infinity) => {
      const k = Math.min(most, -d[from]!, d[to]!);
      if (k <= 0) return;
      (go(from, to).army[NATIONS[n]!] ??= { regular: 0, elite: 0, leader: 0 })[as] += k; d[from]! += k; d[to]! -= k;
    };
    for (const m of known) if (m.side === side) move(m.from, m.to, m.army ? m.army[pile][n] ?? 0 : Infinity);
    // If nobody fell or came in, and it all went from or to one place, then it can only have moved.
    const lost = d.flatMap((x, r) => (x < 0 ? [r] : [])), got = d.flatMap((x, r) => (x > 0 ? [r] : []));
    if (d.reduce((t, x) => t + x, 0) === 0 && (lost.length === 1 || got.length === 1) && a[({ reg: 'resR', eli: 'resE', ldr: 'resL' } as const)[pile]][n] === b[({ reg: 'resR', eli: 'resE', ldr: 'resL' } as const)[pile]][n]) for (const x of lost) for (const y of got) move(x, y);
    d.forEach((x, r) => { if (x) ((x < 0 ? off : on)[r] ??= {})[n] = Object.assign((x < 0 ? off : on)[r]?.[n] ?? [0, 0, 0], { [f]: Math.abs(x) }) as [number, number, number]; });
  });
  for (let i = 0; i < CN; i++) if (a.chr[i]! >= 0 && b.chr[i]! >= 0 && a.chr[i] !== b.chr[i]) go(a.chr[i]!, b.chr[i]!).people.push(i);
  const army = (c: Counts | undefined): Army => Object.fromEntries(Object.entries(c ?? {}).map(([n, [regular, elite, leader]]) => [NATIONS[+n]!, { regular, elite, leader }]));
  const at = (r: number): Standing => ({ free: standing(b, FP, r), shadow: standing(b, SH, r), people: [...peopleAt(b, FP, r), ...peopleAt(b, SH, r)] });
  const places = [...new Set([...Object.keys(off), ...Object.keys(on)].map(Number))].sort((x, y) => x - y), trips = [...moves.values()];
  const inTrip = (r: number, i: number) => trips.some((m, k) => k > i && (m.from === r || m.to === r));
  return [
    ...places.map((r): Change => {
      const notes: string[] = [], gone = Object.keys(off[r] ?? {}).map(Number);
      if (gone.some((n) => off[r]![n]![1] > 0 && (on[r]?.[n]?.[0] ?? 0) > 0)) notes.push('An Elite that takes one hit becomes a Regular.');
      if (gone.some((n) => NATS[FP].includes(n) && (b.deadR[n]! > a.deadR[n]! || b.deadE[n]! > a.deadE[n]! || b.deadL[n]! > a.deadL[n]!))) notes.push(`${me === FP ? 'Figures you lose' : 'Figures they lose'} are out of the game.`);
      if (gone.some((n) => NATS[SH].includes(n) && (b.resR[n]! > a.resR[n]! || b.resE[n]! > a.resE[n]! || b.resL[n]! > a.resL[n]!))) notes.push(`${me === SH ? 'Your figures go' : 'Shadow figures go'} back beside the board and can be used again.`);
      return { c: 'region', region: r, ...at(r), ...(off[r] ? { off: army(off[r]) } : {}), ...(on[r] ? { on: army(on[r]) } : {}), ...(notes.length ? { notes } : {}), ...(inTrip(r, -1) ? { later: true } : {}) };
    }),
    ...trips.map((m, i): Change => ({ c: 'move', ...m, after: [m.from, m.to].filter((r) => !inTrip(r, i)).map((region) => ({ region, ...at(region) })) })),
  ];
}
/** What to do by hand to get from `a` to `b`. `known`: the moves that were made, to tell them from other changes. */
export function changes(a: Game, b: Game, me: Side = FP, known: readonly Went[] = []): Change[] {
  const out: Change[] = figures(a, b, known, me);
  const say = (icon: Extract<Change, { c: 'say' }>['icon'], text: string, region?: number) => out.push({ c: 'say', icon, text, ...(region !== undefined ? { region } : {}) });
  // Figures are limited: when the last ones come in, a card may bring fewer than it says.
  for (let n = 0; n < N; n++) for (const [stock, board, one, many] of [['resR', 'reg', 'Regular', 'Regulars'], ['resE', 'eli', 'Elite', 'Elites'], ['resL', 'ldr', n === SAURON ? 'Nazgûl' : 'Leader', n === SAURON ? 'Nazgûl' : 'Leaders']] as const) {
    const total = (g: Game) => g[board].subarray(n * RN, (n + 1) * RN).reduce((t, k) => t + k, 0), more = total(b) - total(a);
    if (a[stock][n]! > 0 && b[stock][n] === 0 && more > 0) say('flag', `${nationName(n)}: ${more === 1 ? `that was the last ${one}` : `those were the last ${more} ${many}`} beside the board. None are left now, so a card may bring fewer than it says.`);
  }
  for (let r = 0; r < RN; r++) {
    if (a.ctrl[r] !== b.ctrl[r]) {
      const own = HOME[r] === b.ctrl[r];
      say('flag', own ? `${regionName(r)} is free again: take the marker off.` : `Put a ${b.ctrl[r] === SH ? 'Shadow' : 'Free Peoples'} marker on ${regionName(r)}${VP[r] ? ` (${count(VP[r]!, 'point')})` : ''}.`, r);
    } else if (a.siege[r] !== b.siege[r]) say('flag', b.siege[r] ? `${regionName(r)} is under siege: put the defenders in ${HOME[r] === SH ? 'a red Stronghold box' : 'its Stronghold box'}, at the left edge of the board.` : `The siege of ${regionName(r)} is over: move the defenders from the Stronghold box back to the map.`, r);
  }
  for (const side of [SH, FP] as const) { const v = victoryPoints(b, side); if (v !== victoryPoints(a, side)) say('flag', `${side === SH ? 'Shadow' : 'Free Peoples'} victory points: ${v}.`); }
  for (let n = 0; n < N; n++) {
    const moved = a.pol[n] !== b.pol[n], woke = !a.act[n] && !!b.act[n], slept = !!a.act[n] && !b.act[n];
    if (!moved && !woke && !slept) continue;
    const name = nationName(n).replace(/^The /, ''), from = a.pol[n]!, to = b.pol[n]!, lines: string[] = [];
    if (woke) lines.push(`${moved ? 'Turn' : 'Political Track: turn'} the ${name} counter to its blue side, Active.`);
    if (slept) lines.push(`${moved ? 'Turn' : 'Political Track: turn'} the ${name} counter back to its grey side, Passive.`);
    if (moved) lines.unshift(`Political Track: move the ${name} counter ${to > from ? 'down' : 'up'} to ${BOX[to]}.`);
    if (moved && to === 3) lines.push('Its troops can now attack, enter other nations’ lands and be brought in with dice.');
    out.push({ c: 'say', icon: 'war', text: lines.join(' '), track: { nation: n, from, to, active: !!b.act[n] } });
  }
  if (b.mordor >= 0) { if (a.mordor !== b.mordor) say('ring', a.mordor < 0 ? 'The Ring-bearers enter Mordor: put them on step 0 of the Mordor Track.' : `Mordor Track: step ${b.mordor}.`); }
  else {
    if (a.region !== b.region || a.mordor >= 0) say('ring', `Move the Ring-bearers to ${regionName(b.region)}.`, b.region);
    if (a.progress !== b.progress) say('ring', `Fellowship Track: Progress counter on ${b.progress}.`);
  }
  if (a.hidden !== b.hidden) say('ring', b.hidden ? 'Turn the Progress counter to Hidden.' : 'The Fellowship is revealed: turn the Progress counter over.');
  if (a.corruption !== b.corruption) say('ring', `Corruption: ${b.corruption}.`);
  for (let i = 0; i < CN; i++) if (a.chr[i] !== b.chr[i]) {
    const n = name(i), was = a.chr[i]!, now = b.chr[i]!, inside = was === IN_FELLOWSHIP;
    const back = i === GANDALF && b.chr[GANDALF_WHITE] === WAITING ? ' Keep the figure near: Gandalf the White may still come.' : '';
    // Two Companions come back as someone greater: the same figure, with a marker under it.
    if (i === GANDALF && b.chr[GANDALF_WHITE]! >= 0) continue;
    if (i === STRIDER && b.chr[ARAGORN]! >= 0) continue;
    if (i === GANDALF_WHITE && now >= 0 && was === WAITING) say('person', `Put the Gandalf the White marker under the Gandalf figure, in ${regionName(now)}. The Gandalf the White card takes the place of Gandalf the Grey’s.`, now);
    else if (i === ARAGORN && now >= 0 && was === WAITING) say('person', `Put the Aragorn marker under the Strider figure, in ${regionName(now)}. The Aragorn card takes the place of Strider’s.`, now);
    else if (now === GONE && inside) say('person', `${who(i)} is out of the game: take the figure and the counter out of the Fellowship box, and the card out of the Guide box. ${back ? 'The counter and the card go back in the game box.' : 'All three go back in the game box.'}${back}`);
    else if (now === GONE && was >= 0) say('person', `${who(i)} is out of the game: take the figure off the map and put the card away.${back}`, was);
    else if (inside && now >= 0) say('person', `${who(i)} leaves the Fellowship: move the figure to ${regionName(now)}. Put the counter back in the game box: it is no longer needed. Lay the card on the table in front of ${me === FP ? 'you: its abilities still count' : 'the Free Peoples’ side'}.`, now);
    // Only after an undo:
    else if (now === IN_FELLOWSHIP) say('person', `${who(i)} is back in the Fellowship: put the figure and the counter in the Fellowship box, and the card in the Guide box.`);
    else if (now === WAITING) say('person', i === GANDALF_WHITE || i === ARAGORN ? `Take the ${who(i)} marker away, and set the card aside again.` : `Take ${n}’s figure off the map, and set the card aside again.`);
    else if (was === GONE && now >= 0) say('person', `${who(i)} is back in the game: put the figure in ${regionName(now)}.`, now);
    else if (was === WAITING && now >= 0) say('person', `Put ${n}’s figure in ${regionName(now)}, with the card beside the board.`, now);
  }
  if (a.guide !== b.guide) say('person', b.guide === GOLLUM ? 'Gollum is now the Guide: put the Gollum card in the Guide box, and the Gollum figure beside the Ring-bearers.' : `${who(b.guide)} is now the Guide: put ${name(b.guide)}’s card on top in the Guide box.`);
  if (a.huntSh !== b.huntSh || a.huntFp !== b.huntFp) say('eye', `Hunt Box: ${count(b.huntSh, me === SH ? 'die of yours' : 'Shadow die', me === SH ? 'dice of yours' : 'Shadow dice')}${b.huntFp ? ` and ${b.huntFp} ${me === SH ? 'of the Free Peoples' : 'of yours'}` : ''}.`);
  for (const p of [0, 1] as const) { const k = a.piles[me][p].length - b.piles[me][p].length; if (k > 0) say('card', `Draw ${count(k, `${p === 0 ? 'Character' : 'Strategy'} card`)}.`); else if (k < 0) say('card', `Put the last ${count(-k, `${p === 0 ? 'Character' : 'Strategy'} card`)} you drew back on top of its deck.`); }
  const them = me === FP ? SH : FP, theirs = them === SH ? 'The Shadow’s' : 'The Free Peoples’';
  for (const c of b.table[them]) if (!a.table[them].includes(c)) say('card', `${theirs} ${CARDS[them][c]!.name} stays in play. ${CARDS[them][c]!.does}`);
  for (const c of a.table[them]) if (!b.table[them].includes(c)) say('card', `${theirs} ${CARDS[them][c]!.name} is gone.`);
  for (const c of a.table[me]) if (!b.table[me].includes(c)) say('card', `Take ${CARDS[me][c]!.name} off the table.`);
  const given = a.rings[FP] - b.rings[FP], used = a.rings[FP] + a.rings[SH] - b.rings[FP] - b.rings[SH];
  if (given > 0) say('ring', me === FP ? `Turn the Elven Ring you used to its eye side and give it to the Shadow. You have ${count(b.rings[FP], 'Elven Ring')} left.` : 'The Elven Ring they used comes to you, eye side up.');
  if (given < 0) say('ring', 'Put the Elven Ring back in the Free Peoples’ box, Ring side up.');
  if (used > 0) say('ring', `The Elven Ring ${me === SH ? 'you' : 'the Shadow'} used is out of the game: take it off the board.`);
  if (used < 0) say('ring', `Give the Elven Ring back to ${me === SH ? 'your side' : 'the Shadow'}, eye side up.`);
  return out;
}

// ---- news ----------------------------------------------------------------------------------------------------------
/** `target`: the lowest of the dice that hits, if that means anything here. */
export interface Item { side: Side | -1; text: string; dice?: number[]; target?: number; faces?: string[]; big?: boolean; about?: 'battle' | 'hunt' }
export const tileText = (i: number): string => {
  const t = TILES[i]!;
  const worth = t.value === 'eye' ? 'an Eye' : t.value === 'die' ? 'a die roll of damage' : t.value < 0 ? `heals ${-t.value} Corruption` : t.value === 0 ? 'no damage' : `${t.value} damage`;
  return `${worth}${t.reveal ? ', reveals the Fellowship' : ''}${t.stop ? ', and it stays on its step' : ''}`;
};
/** "You score 3 hits: 2 from the roll (5 or more), 1 from No Quarter." */
function tallyText(t: Tally, who_: string): string {
  const total = t.sum.reduce((k, x) => k + x.n, 0), or = (d: number) => (d === 6 ? 'only a 6 hits' : `${d} or more hits`);
  const wall = t.wall === 'siege' ? ', against a Stronghold' : t.wall === 'fort' ? ', in the first round against a City or fortification' : '';
  const parts = t.sum.map(({ from, n }) => (n < 0 ? `less ${-n} for ${from}` : from === 'roll' ? `${n} from the roll (${or(t.target)}${wall})` : from === 'reroll' ? `${n} from the Leader re-roll${t.retarget === t.target ? '' : ` (${or(t.retarget)})`}` : `${n} from ${from}`));
  if (!parts.length) return `${who_} no hits${t.part === 'round' ? `: ${or(t.target)}${wall}` : ''}.`;
  return `${who_} ${total === 0 ? 'no hits' : count(total, 'hit')}: ${parts.join(', ')}.`;
}
export function items(news: readonly News[], me: Side = FP): Item[] {
  const out: Item[] = [], them = me === FP ? SH : FP, They = them === SH ? 'The Shadow' : 'The Free Peoples', s = them === SH ? 's' : '';
  const name_ = (side: Side) => (side === me ? 'You' : They);
  for (const x of news) switch (x.n) {
    case 'turn': out.push({ side: -1, text: `Turn ${x.turn}`, big: true }); break;
    case 'choice': break; // told apart, with the map
    case 'rolled': out.push({ side: x.side, text: x.side === me ? 'Your Action dice' : `${They} roll${s} ${them === SH ? 'its' : 'their'} Action dice`, faces: x.dice }); break;
    case 'dice': {
      const why = { battle: 'attack roll', reroll: 'Leader re-roll', combat_card: 'Combat card attack', hunt: x.q.side === me ? 'hunt the Fellowship' : 'hunts the Fellowship', hunt_reroll: x.q.side === me ? 'hunt again' : 'hunts again', tile: 'rolls for the tile', event: 'roll for the card' }[x.q.why];
      out.push({ side: x.q.side, text: x.q.why === 'tile' ? 'A die for the tile' : `${name_(x.q.side)}: ${why}`, dice: x.dice, ...(x.target !== undefined ? { target: x.target } : {}), ...(x.q.why === 'event' ? {} : { about: /hunt|tile/.test(x.q.why) ? 'hunt' as const : 'battle' as const }) });
      break;
    }
    case 'tally': out.push({ side: x.t.side, text: tallyText(x.t, x.t.side === me ? 'You score' : `${They} score${s}`) }); break;
    case 'tile': out.push({ side: SH, text: `Hunt tile: ${tileText(x.tile)}` }); break;
    case 'companion': out.push({ side: SH, text: `The lot falls on ${who(x.who)}.` }); break;
    case 'stolen': out.push({ side: SH, text: me !== FP ? 'The Free Peoples lose a random Character card.'
      : x.card !== undefined ? `You lose a random Character card: discard ${CARDS[FP][x.card]!.name}.`
        : x.rest ? 'You lose a random Character card: shuffle those you have not told the app about, and discard one.' : 'You lose a random Character card: shuffle yours and discard one.' }); break;
    case 'cards': for (const side of [FP, SH] as const) { const c = x.cards[side]; if (c >= 0) { const k = CARDS[side][c]!; out.push({ side, text: `${side === me ? 'You play' : `${They} play${s}`} ${k.combat} (${k.name})` }); } } break;
    case 'pick': {
      const { q, a } = x, say = (text: string) => out.push({ side: q.side, text });
      if (q.side === me) { if (q.why === 'discard') say(`You discard a ${pileOf(a as number) === 0 ? 'Character' : 'Strategy'} card.`); break; }
      if (q.why === 'hunt_dice') say(`The Shadow sets aside ${count(a as number, 'die', 'dice')} to hunt.`);
      else if (q.why === 'use_table_card' && a === true) say(`${They} use${s} ${CARDS[q.side][q.about as number]!.name}.`);
      else if (q.why === 'hunt_card' && (a as number) >= 0) say(`They use ${CARDS[FP][a as number]!.name}.`);
      else if (q.why === 'press_on') say(a ? `${They} press${them === SH ? 'es' : ''} on.` : `${They} stop${s} the attack.`);
      else if (q.why === 'into_siege') say(a ? 'The defenders fall back into the Stronghold.' : 'The defenders fight in the field.');
      else if (q.why === 'retreat') say((a as number) >= 0 ? `${They} retreat${s} to ${regionName(a as number)}.` : `${They} hold${s} ${them === SH ? 'its' : 'their'} ground.`);
      else if (q.why === 'advance') { const k = stackUnits(a as Stack); say(k ? `${count(k, them === SH ? 'Shadow unit' : 'Free Peoples unit')} move${k === 1 ? 's' : ''} in.` : `${They} stay${s} where ${them === SH ? 'it is' : 'they are'}.`); }
      else if (q.why === 'strip_card' && (a as number) >= 0) say(`The Shadow removes ${CARDS[FP][a as number]!.name}.`);
      else if (q.why === 'declare' && (a as number) >= 0) say(`The Fellowship is declared in ${regionName(a as number)}.`);
      else if (q.why === 'enter_mordor' && a === true) say('The Fellowship enters Mordor.');
      else if (q.why === 'revealed_at') say(`The Fellowship is found in ${regionName((a as { to: number }).to)}.`);
      else if (q.why === 'hunt_casualty') say(a === 'ring' ? 'The Ring-bearers use the Ring.' : a === 'guide' ? 'The Guide takes the blow.' : 'A Companion takes the blow, by lot.');
      else if (q.why === 'guide_ability' && a === true) say(`${who((q.about as { guide: number }).guide)} softens the blow.`);
      else if (q.why === 'white_rider' && a === true) say('Gandalf the White silences the Nazgûl.');
      break;
    }
  }
  return out;
}
export const idOf = (r: number): string => REGION_IDS[r]!;
