// Says what happened in plain words, and what to change on the real board.

import { NATIONS, NATION_NAME, REGION_IDS, type Nation } from '../regions';
import type { Figures } from '../setup';
import type { Act, Choice } from './actions';
import { FEATURES, MINDS, features, pack, type Feature } from './bot';
import { FP, HOME, N, NATS, RN, SH, VP, regionName, type Side } from './board';
import { CARDS } from './cardlist';
import { GOLLUM } from './hunt';
import { CHARACTERS, CN, GONE, IN_FELLOWSHIP, TILES, stackUnits, victoryPoints, type Face, type Game, type Stack } from './state';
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
    case 'diplomacy': return t(`${nationName(act.nation)}: a step towards war`);
    case 'recruit': return t('Brings in new figures', act.list.map((x) => `${x.figure === 'leader' ? (x.nation === 6 ? 'A Nazgûl' : `A ${nationName(x.nation)} Leader`) : `${x.figure === 'elite' ? 'An' : 'A'} ${x.figure === 'elite' ? 'Elite' : 'Regular'} (${nationName(x.nation)})`} in ${regionName(x.region)}.`), act.list.map((x) => x.region));
    case 'minion': return t(`${who(act.who)} appears`, [`In ${regionName(act.region)}. One more Shadow die from next turn.`], [act.region]);
    case 'voice': return t('Saruman raises Isengard', [act.elites ? 'Two Regulars in Orthanc become Elites.' : 'One Regular in each Isengard settlement.']);
    case 'draw': return t('Draws an Event card', [act.pile === 0 ? 'Character deck.' : 'Strategy deck.']);
    case 'card': { const c = CARDS[side][act.card]!; return t(c.name, [c.does]); }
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
/** The main thing a side gained from what it did. */
export function reason(from: Game, to: Game, side: Side = SH): string | null {
  const WHY = side === SH ? WHY_DARK : WHY_FREE, sign = side === SH ? 1 : -1;
  const w = pack(MINDS[side].weights).map((x) => x * sign), h = MINDS[side].habits, a = features(from, h).slice(), b = features(to, h);
  // Nearly everything helps in the race, so name that only when there is nothing plainer to say.
  let best = 0.4, at = -1;
  for (let i = 1; i < w.length; i++) { const gain = (b[i]! - a[i]!) * w[i]!; if (gain > best && WHY[FEATURES[i]!]) { best = gain; at = i; } }
  if (at < 0 && (b[0]! - a[0]!) * w[0]! > 0.4) at = 0;
  return at < 0 ? null : WHY[FEATURES[at]!]!;
}

// ---- what to change on the board -------------------------------------------------------------------------------
export type Change =
  | { c: 'region'; region: number; free: Army; shadow: Army; people: number[] }
  | { c: 'say'; icon: 'war' | 'flag' | 'ring' | 'person' | 'card' | 'eye'; text: string; region?: number };

const BOX = ['the top box', 'the second box', 'the third box', 'At War'];
export function changes(a: Game, b: Game): Change[] {
  const out: Change[] = [];
  const say = (icon: Extract<Change, { c: 'say' }>['icon'], text: string, region?: number) => out.push({ c: 'say', icon, text, ...(region !== undefined ? { region } : {}) });
  for (let r = 0; r < RN; r++) {
    let differs = false;
    for (let n = 0; n < N && !differs; n++) { const i = n * RN + r; differs = a.reg[i] !== b.reg[i] || a.eli[i] !== b.eli[i] || a.ldr[i] !== b.ldr[i]; }
    for (let i = 0; i < CN && !differs; i++) differs = (a.chr[i] === r) !== (b.chr[i] === r);
    if (differs) out.push({ c: 'region', region: r, free: standing(b, FP, r), shadow: standing(b, SH, r), people: [...peopleAt(b, FP, r), ...peopleAt(b, SH, r)] });
  }
  for (let r = 0; r < RN; r++) {
    if (a.ctrl[r] !== b.ctrl[r]) {
      const own = HOME[r] === b.ctrl[r];
      say('flag', own ? `${regionName(r)} is free again: take the marker off.` : `Put a ${b.ctrl[r] === SH ? 'Shadow' : 'Free Peoples'} marker on ${regionName(r)}${VP[r] ? ` (${count(VP[r]!, 'point')})` : ''}.`, r);
    } else if (a.siege[r] !== b.siege[r]) say('flag', b.siege[r] ? `${regionName(r)} is under siege: put the defenders in its Stronghold box.` : `The siege of ${regionName(r)} is over.`, r);
  }
  for (const side of [SH, FP] as const) { const v = victoryPoints(b, side); if (v !== victoryPoints(a, side)) say('flag', `${side === SH ? 'Shadow' : 'Free Peoples'} victory points: ${v}.`); }
  for (let n = 0; n < N; n++) {
    const moved = a.pol[n] !== b.pol[n], woke = !a.act[n] && !!b.act[n];
    if (moved || woke) say('war', `${nationName(n)}: ${[...(woke ? ['turn the counter to Active'] : []), ...(moved ? [b.pol[n] === 3 ? 'now At War' : `move the counter to ${BOX[b.pol[n]!]}`] : [])].join(', ')}.`);
  }
  if (b.mordor >= 0) { if (a.mordor !== b.mordor) say('ring', a.mordor < 0 ? 'The Ring-bearers enter Mordor: put them on step 0 of the Mordor Track.' : `Mordor Track: step ${b.mordor}.`); }
  else {
    if (a.region !== b.region) say('ring', `Move the Ring-bearers to ${regionName(b.region)}.`, b.region);
    if (a.progress !== b.progress) say('ring', `Fellowship Track: Progress counter on ${b.progress}.`);
  }
  if (a.hidden !== b.hidden) say('ring', b.hidden ? 'Turn the Progress counter to Hidden.' : 'The Fellowship is revealed: turn the Progress counter over.');
  if (a.corruption !== b.corruption) say('ring', `Corruption: ${b.corruption}.`);
  for (let i = 0; i < CN; i++) if (a.chr[i] !== b.chr[i]) {
    if (b.chr[i] === GONE && a.chr[i]! >= IN_FELLOWSHIP) say('person', `${who(i)} is out of the game.`);
    else if (a.chr[i] === IN_FELLOWSHIP) say('person', `${who(i)} leaves the Fellowship.`, b.chr[i]!);
  }
  if (a.guide !== b.guide) say('person', `${who(b.guide)} is now the Guide.`);
  if (a.huntSh !== b.huntSh || a.huntFp !== b.huntFp) say('eye', `Hunt Box: ${count(b.huntSh, 'Shadow die', 'Shadow dice')}${b.huntFp ? ` and ${b.huntFp} of yours` : ''}.`);
  for (const p of [0, 1] as const) { const k = a.piles[FP][p].length - b.piles[FP][p].length; if (k > 0) say('card', `Draw ${count(k, `${p === 0 ? 'Character' : 'Strategy'} card`)}.`); }
  for (const c of b.table[SH]) if (!a.table[SH].includes(c)) say('card', `The Shadow’s ${CARDS[SH][c]!.name} stays in play. ${CARDS[SH][c]!.does}`);
  for (const c of a.table[SH]) if (!b.table[SH].includes(c)) say('card', `The Shadow’s ${CARDS[SH][c]!.name} is gone.`);
  for (const c of a.table[FP]) if (!b.table[FP].includes(c)) say('card', `Take ${CARDS[FP][c]!.name} off the table.`);
  if (b.rings[FP] !== a.rings[FP]) say('ring', `You have ${count(b.rings[FP], 'Elven Ring')} left.`);
  return out;
}

// ---- news ----------------------------------------------------------------------------------------------------------
export interface Item { side: Side | -1; text: string; dice?: number[]; faces?: string[]; big?: boolean }
export const tileText = (i: number): string => {
  const t = TILES[i]!;
  return `${t.value === 'eye' ? 'Eye' : t.value === 'die' ? 'a die roll' : t.value}${t.reveal ? ', reveals the Fellowship' : ''}${t.stop ? ', stops it' : ''}`;
};
export function items(news: readonly News[]): Item[] {
  const out: Item[] = [];
  for (const x of news) switch (x.n) {
    case 'turn': out.push({ side: -1, text: `Turn ${x.turn}`, big: true }); break;
    case 'choice': break; // told apart, with the map
    case 'rolled': out.push({ side: x.side, text: x.side === SH ? 'The Shadow rolls its Action dice' : 'Your Action dice', faces: x.dice }); break;
    case 'dice': {
      const why = { battle: 'attack roll', reroll: 'Leader re-roll', combat_card: 'Combat card attack', hunt: 'hunts the Fellowship', hunt_reroll: 'hunts again', tile: 'rolls for the tile', event: 'rolls for the card' }[x.q.why];
      out.push({ side: x.q.side, text: `${x.q.side === SH ? 'The Shadow' : 'You'}: ${why}`, dice: x.dice });
      break;
    }
    case 'tile': out.push({ side: SH, text: `Hunt tile: ${tileText(x.tile)}` }); break;
    case 'companion': out.push({ side: SH, text: `The lot falls on ${who(x.who)}.` }); break;
    case 'stolen': out.push({ side: SH, text: 'You lose a random Character card: shuffle yours and discard one.' }); break;
    case 'cards': for (const s of [FP, SH] as const) { const c = x.cards[s]; if (c >= 0) { const k = CARDS[s][c]!; out.push({ side: s, text: `${s === SH ? 'The Shadow plays' : 'You play'} ${k.combat} (${k.name})` }); } } break;
    case 'pick': {
      const { q, a } = x;
      if (q.side !== SH) break;
      if (q.why === 'hunt_dice') out.push({ side: SH, text: `The Shadow sets aside ${count(a as number, 'die', 'dice')} to hunt.` });
      else if (q.why === 'use_table_card' && a === true) out.push({ side: SH, text: `The Shadow uses ${CARDS[SH][q.about as number]!.name}.` });
      else if (q.why === 'press_on') out.push({ side: SH, text: a ? 'The Shadow presses on.' : 'The Shadow stops the attack.' });
      else if (q.why === 'into_siege') out.push({ side: SH, text: a ? 'The defenders fall back into the Stronghold.' : 'The defenders fight in the field.' });
      else if (q.why === 'retreat') out.push({ side: SH, text: (a as number) >= 0 ? `The Shadow retreats to ${regionName(a as number)}.` : 'The Shadow holds its ground.' });
      else if (q.why === 'advance') { const k = stackUnits(a as Stack); out.push({ side: SH, text: k ? `${count(k, 'Shadow unit')} move in.` : 'The Shadow stays where it is.' }); }
      else if (q.why === 'strip_card' && (a as number) >= 0) out.push({ side: SH, text: `The Shadow removes ${CARDS[FP][a as number]!.name}.` });
      break;
    }
  }
  return out;
}
export const idOf = (r: number): string => REGION_IDS[r]!;
