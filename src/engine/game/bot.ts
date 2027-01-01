// The computer players. Both sides use the same idea: try each move on a copy of the board, score
// what comes out, and take the best. They never look at hidden things: before trying a move, the copy's
// draw piles, dice to come and the other side's hand are shuffled.

import { choices, take, type Act, type Choice } from './actions';
import { chance, type Ask, type Pick, type Rules } from './ask';
import { combatFits, defenders, type Battle, type Loss } from './battle';
import { DIST, FANGORN, FP, HOME, MINAS_MORGUL, MORANNON, N, NAT, RN, SET, SH, STRONGHOLD, VP, other, type Side } from './board';
import { CARDS, STAYS, pileOf } from './cardlist';
import { cardProblem } from './cards';
import { GOLLUM, canEnterMordor, declare, enterMordor, freeHaven } from './hunt';
import {
  ARAGORN, CHARACTERS, CN, FOR_MORDOR, GANDALF, GANDALF_WHITE, IN_FELLOWSHIP, IN_POOL, MOUTH, SARUMAN, STRIDER, TILES, WITCH_KING,
  clone, companions, leadership, nazgulAt, shuffle, stackUnits, unitsAt, victoryPoints, type Face, type Game, type Stack,
} from './state';
import { play } from './turn';

// ---- what a position is worth ---------------------------------------------------------------------------
// Mostly it is a race: can the Ring-bearers finish before the Ring or the Shadow's armies stop them?
// The rest of the numbers below describe how well each side is placed. Each has a weight, in points for
// the Shadow: 25 points more means winning about 2.7 times as often.
export const FEATURES = [
  'race', 'revealed', 'shield', 'stalker', 'huntDice',
  'vp', 'threat', 'grip', 'siege', 'freeVp', 'freeThreat', 'freeGrip',
  'shadowRegular', 'shadowElite', 'nazgul', 'freeRegular', 'freeElite', 'freeLeader',
  'isengard', 'sauron', 'southrons', 'shadowWar', 'freeSteps', 'freeActive', 'freeWar',
  'saruman', 'witchKing', 'mouth', 'aragorn', 'gandalfWhite', 'abroad',
  'shadowHand', 'freeHand', 'shadowTable', 'freeTable', 'shadowTiles', 'freeTiles', 'shadowRings', 'freeRings',
] as const;
export type Feature = (typeof FEATURES)[number];
export type Weights = Record<Feature, number>;
/** Habits that are not part of the score. */
export interface Habits {
  /** How much armies count further away, and how much a Stronghold multiplies its defenders. */
  decay: number; walls: number;
  /** The race: victory points the Shadow gains a turn, steps the Fellowship makes a turn, and how sure we are of both. */
  conquest: number; pace: number; doubt: number;
  /** Victory points the Free Peoples could win a turn by storming the Shadow's Strongholds (four are enough). */
  raid: number;
  /** Extra points for moving or hiding the Fellowship: steps lost today are never made up. */
  hurry: number;
  huntDice: number; mordorDice: number; willCost: number; flexCost: number; ringCost: number;
}
export interface Mind { weights: Weights; habits: Habits }
/** What each side has learned: these numbers come from some 6,000 practice games between the two bots,
 *  in which every number was varied a little to see which changes won more often. How hard the Shadow hunts
 *  and guards its Strongholds was then settled by matches against several kinds of opponent. */
export const MINDS: Record<Side, Mind> = {
  // The Free Peoples
  0: {
    weights: {
      race: 10.5, revealed: 0.962, shield: 0, stalker: 2.01, huntDice: 1.05, vp: 4.48, threat: 1.87, grip: 2.16, siege: 3.13,
      freeVp: -15.9, freeThreat: -10.5, freeGrip: -2.74, shadowRegular: 0.421, shadowElite: 0.545, nazgul: 0.702, freeRegular: -1.37, freeElite: -1.54, freeLeader: -0.753,
      isengard: 4.88, sauron: 1.15, southrons: 4.12, shadowWar: 3.72, freeSteps: -3.07, freeActive: -0.776, freeWar: -1.04, saruman: 3.78, witchKing: 19,
      mouth: 25.1, aragorn: -8.61, gandalfWhite: -12.1, abroad: -0.542, shadowHand: 0.942, freeHand: -0.234, shadowTable: 2.56, freeTable: -1.9, shadowTiles: 2.31,
      freeTiles: -3.1, shadowRings: 1.39, freeRings: -1.71,
    },
    habits: {
      decay: 0.249, walls: 1.44, conquest: 0.956, pace: 2.31, doubt: 4.76, huntDice: 0.851, mordorDice: 3.46, willCost: 3.81, flexCost: 0.265,
      ringCost: 3.17, hurry: 2.21, raid: 0.2,
    },
  },
  // The Shadow
  1: {
    weights: {
      race: 19.8, revealed: 0.846, shield: 0, stalker: 0.992, huntDice: 0.983, vp: 8.4, threat: 4.42, grip: 1.23, siege: 2.28,
      freeVp: -30, freeThreat: -20, freeGrip: -6.4, shadowRegular: 0.3, shadowElite: 1.35, nazgul: 0.421, freeRegular: -0.235, freeElite: -0.625, freeLeader: -0.426,
      isengard: 3.1, sauron: 2.06, southrons: 2.64, shadowWar: 2.84, freeSteps: -1.07, freeActive: -1.65, freeWar: -2.52, saruman: 11.3, witchKing: 13,
      mouth: 6.35, aragorn: -12.3, gandalfWhite: -5.12, abroad: -0.449, shadowHand: 0.492, freeHand: -1.57, shadowTable: 2.41, freeTable: -3.72, shadowTiles: 2.46,
      freeTiles: -2.7, shadowRings: 0.974, freeRings: -2.39,
    },
    habits: {
      decay: 0.36, walls: 3.32, conquest: 0.396, pace: 1.39, doubt: 2.19, huntDice: 3.2, mordorDice: 3, willCost: 2.2, flexCost: 0.872,
      ringCost: 6.95, hurry: 1.03, raid: 0.4,
    },
  },
};

const TARGETS: Record<Side, readonly number[]> = { 0: VP.flatMap((v, r) => (v && HOME[r] === SH ? [r] : [])), 1: VP.flatMap((v, r) => (v && HOME[r] === FP ? [r] : [])) };
const ROAD = DIST[MORANNON]!.map((d, r) => Math.min(d, DIST[MINAS_MORGUL]![r]!));

// Work space, kept between calls to save time.
const FORCE = [new Float64Array(RN), new Float64Array(RN)] as const, PLACES = [new Uint8Array(RN * N), new Uint8Array(RN * N)] as const, HELD = [0, 0], FADE = new Float64Array(7);
const TILE_SIDE = TILES.flatMap((x, i) => (x.kind === 'standard' ? [] : [[i, x.kind === 'shadow'] as const]));
const F = new Float64Array(FEATURES.length);
/** From the last position described: how likely the Free Peoples are to win by the Ring, and by storm. */
const CHANCE = { ring: 0, storm: 0 };

/** The chance that the Ring-bearers survive the rest of the road: [steps to go][corruption they can still take, in halves].
 *  Damage per step is what the Hunt deals on average, with the Shadow's cards and the odd lost turn mixed in. */
const SURVIVE: readonly Float64Array[] = (() => {
  // Chances of 0, 1, 2 and 3 damage: on the road most steps are not found; in Mordor every step draws a tile.
  const road = [0.66, 0.15, 0.11, 0.08], mordor = [0.14, 0.27, 0.32, 0.27], size = 2 * 20 + 1;
  const table = [new Float64Array(size).fill(1)];
  table[0]![0] = 0;
  for (let togo = 1; togo <= 24; togo++) {
    const row = new Float64Array(size), before = table[togo - 1]!, hit = togo <= 5 ? mordor : road;
    for (let h = 1; h < size; h++) for (let d = 0; d < 4; d++) if (h - 2 * d > 0) row[h]! += hit[d]! * before[h - 2 * d]!;
    table.push(row);
  }
  return table;
})();
/** The chance of the Fellowship surviving, whatever the armies do. */
export function survival(g: Game, togo: number): number {
  let shield = 0;
  for (let i = 0; i <= 6; i++) if (g.chr[i] === IN_FELLOWSHIP) shield += CHARACTERS[i]!.level;
  // Standing still in Mordor will cost a point when the turn ends.
  const left = 12 - g.corruption - (g.mordor >= 0 && !g.strove ? 1 : 0) + 0.45 * shield + (g.guide === GOLLUM ? 1 : 0);
  const h = Math.max(0, Math.min(39.99, 2 * left)), k = Math.min(23.99, togo), i = Math.floor(h), j = Math.floor(k), x = h - i, y = k - j;
  const a = SURVIVE[j]!, b = SURVIVE[j + 1]!;
  return (1 - y) * ((1 - x) * a[i]! + x * a[i + 1]!) + y * ((1 - x) * b[i]! + x * b[i + 1]!);
}

/** Describe a position. The answer is overwritten by the next call. */
export function features(g: Game, h: Habits): Float64Array {
  let shield = 0, abroad = 0;
  for (let i = 0; i <= 6; i++) if (g.chr[i] === IN_FELLOWSHIP) shield += CHARACTERS[i]!.level; else if (g.chr[i]! >= 0) abroad++;

  // The war: figures, and what they can reach.
  const { reg, eli, ldr } = g, total = [0, 0, 0, 0, 0, 0];
  for (const s of [0, 1] as const) { FORCE[s].fill(0); HELD[s] = 0; }
  for (let n = 0, k = 0; n < N; n++) {
    const s = n < 5 ? FP : SH, keen = g.pol[n] === 3 ? 1 : 0.6, f = FORCE[s];
    for (let r = 0; r < RN; r++, k++) {
      const a = reg[k]!, b = eli[k]!, c = ldr[k]!;
      if (a + b + c === 0) continue;
      total[s * 3]! += a; total[s * 3 + 1]! += b; total[s * 3 + 2]! += c;
      if (f[r] === 0) PLACES[s][HELD[s]!++] = r;
      f[r]! += (a + 1.6 * b + 0.5 * c) * keen;
    }
  }
  for (let i = 0; i < CN; i++) { const r = g.chr[i]!, f = FORCE[CHARACTERS[i]!.side]; if (r >= 0 && f[r]! > 0) f[r]! += 0.6 * CHARACTERS[i]!.leadership; }
  FADE[0] = 1;
  for (let m = 1; m <= 6; m++) FADE[m] = FADE[m - 1]! * h.decay;
  const threat = [0, 0], grip = [0, 0];
  let siege = 0;
  for (const s of [FP, SH] as const) {
    const o = other(s), mine = FORCE[s], theirs = FORCE[o], here = PLACES[s], there = PLACES[o], nh = HELD[s]!, nt = HELD[o]!;
    for (const x of TARGETS[s]) {
      if (g.ctrl[x] === s) continue;
      const far = DIST[x]!;
      let a = 0, near = 0, d = 0.6;
      for (let k = 0; k < nh; k++) { const r = here[k]!, m = far[r]!; if (m <= 6) { a += mine[r]! * FADE[m]!; if (m <= 1 && mine[r]! > near) near = mine[r]!; } }
      for (let k = 0; k < nt; k++) {
        const r = there[k]!, m = far[r]!;
        if (m === 0) d += theirs[r]! * (SET[x] === STRONGHOLD ? h.walls : 1.3); else if (m <= 2) d += theirs[r]! * 0.35 * FADE[m]!;
      }
      threat[s]! += VP[x]! * (a * a) / (a * a + d * d);
      grip[s]! += VP[x]! * (near * near) / (near * near + d * d);
      if (s === SH && g.siege[x]) siege++;
    }
  }
  const vs = victoryPoints(g, SH), vf = victoryPoints(g, FP);

  // The race. Steps to the Crack of Doom, with a bit more if they must hide first.
  const togo = (g.mordor >= 0 ? 5 - g.mordor : 5 + Math.max(0, ROAD[g.region]! - g.progress)) + (g.hidden ? 0 : 0.7);
  const journey = togo / h.pace, conquest = Math.max(0, 10 - vs - 0.3 * grip[SH]! - 0.15 * threat[SH]!) / h.conquest;
  const stopped = 1 / (1 + Math.exp((conquest - journey) / h.doubt));
  // The Free Peoples win by the Ring, or by storming an ill-guarded Shadow first.
  const raid = Math.max(0, 4 - vf - 0.5 * grip[FP]! - 0.2 * threat[FP]!) / Math.max(0.01, h.raid);
  const stormed = 0.95 / (1 + Math.exp((raid - conquest) / h.doubt));
  const carried = survival(g, togo) * (1 - stopped);
  CHANCE.ring = carried; CHANCE.storm = stormed;
  const free = Math.min(0.995, Math.max(0.005, 1 - (1 - carried) * (1 - stormed)));

  let j = 0;
  F[j++] = Math.log((1 - free) / free); F[j++] = g.hidden ? 0 : 1; F[j++] = shield;
  F[j++] = g.mordor < 0 && (nazgulAt(g, g.region) > 0 || g.chr[WITCH_KING] === g.region) ? 1 : 0; F[j++] = Math.min(5, g.huntSh);
  F[j++] = vs; F[j++] = threat[SH]!; F[j++] = grip[SH]!; F[j++] = siege; F[j++] = vf; F[j++] = threat[FP]!; F[j++] = grip[FP]!;
  F[j++] = total[3]!; F[j++] = total[4]!; F[j++] = total[5]!; F[j++] = total[0]!; F[j++] = total[1]!; F[j++] = total[2]!;

  // Politics, characters and cards.
  let war = 0, steps = 0, active = 0, freeWar = 0;
  for (let n = 0; n < N; n++) if (n >= 5) war += g.pol[n] === 3 ? 1 : 0; else { steps += g.pol[n]!; active += g.act[n]!; freeWar += g.pol[n] === 3 ? 1 : 0; }
  F[j++] = g.pol[5]!; F[j++] = g.pol[6]!; F[j++] = g.pol[7]!; F[j++] = war; F[j++] = steps; F[j++] = active; F[j++] = freeWar;
  for (const i of [SARUMAN, WITCH_KING, MOUTH, ARAGORN, GANDALF_WHITE]) F[j++] = g.chr[i]! >= 0 ? 1 : 0;
  F[j++] = abroad; F[j++] = g.hands[SH].length; F[j++] = g.hands[FP].length; F[j++] = g.table[SH].length; F[j++] = g.table[FP].length;
  let st = 0, ft = 0;
  for (const [i, dark] of TILE_SIDE) if (g.tile[i] === IN_POOL || g.tile[i] === FOR_MORDOR) { if (dark) st++; else ft++; }
  F[j++] = st; F[j++] = ft; F[j++] = g.rings[SH]; F[j++] = g.rings[FP];
  return F;
}

const VP_AT = FEATURES.indexOf('vp'), FREE_VP_AT = FEATURES.indexOf('freeVp');
/** The value of a position for the Shadow. The Free Peoples want it low. */
export function score(g: Game, w: ArrayLike<number>, h: Habits): number {
  if (g.winner >= 0) return g.winner === SH ? 1000 : -1000;
  const f = features(g, h);
  let t = 0;
  for (let i = 0; i < f.length; i++) t += f[i]! * w[i]!;
  // Enough conquests win when the turn ends.
  if (f[VP_AT]! >= 10) t += 300; else if (f[FREE_VP_AT]! >= 4) t -= 300;
  return t;
}
export const pack = (w: Weights): number[] => FEATURES.map((k) => w[k]);

// ---- quick answers -----------------------------------------------------------------------------------------
// Used inside the try-outs, for both sides, and for choices too small to try out.
const heft = (s: Stack) => stackUnits(s) + 0.6 * s.eli.reduce((a, b) => a + b, 0);
/** What a card in hand is worth keeping for. */
export const cardWorth = (g: Game, side: Side, c: number): number =>
  (cardProblem(g, side, c) ? 0 : 1) + (STAYS[side].includes(c) ? 0.6 : 0) + (CARDS[side][c]!.type === 'character' ? 0.2 : 0)
  + (/Hunt in Mordor|Heal|Corruption|Hunt tile|Three|five/.test(CARDS[side][c]!.does) ? 0.5 : 0);
const cheapest = (g: Game, side: Side, l: readonly number[]) => l.reduce((a, b) => (cardWorth(g, side, b) < cardWorth(g, side, a) ? b : a));

export function quick(q: Pick, g: Game): unknown {
  const o = q.options, side = q.side;
  switch (q.why) {
    case 'casualty': {
      const l = o as readonly Loss[], { region, hits } = q.about as { region: number; hits: number };
      // With five units or fewer every unit is a die, so weaken Elites first; otherwise Regulars go.
      const reduce = l.find((x) => x.how === 'reduce'), regular = l.find((x) => x.how === 'regular');
      return (unitsAt(g, side, region) <= 5 && hits < 3 ? reduce ?? regular : regular ?? reduce) ?? l[0];
    }
    case 'discard': case 'lose_card': return cheapest(g, side, o as readonly number[]);
    case 'guide': return !g.hidden && o.includes(STRIDER) ? STRIDER : o.includes(GANDALF) ? GANDALF : o[0];
    case 'into_siege': { const b = q.about as Battle; return heft(b.army) + leadership(g, b.army) * 0.5 > heft(defenders(g, b)) * 0.8; }
    case 'press_on': {
      const b = q.about as Battle, a = heft(b.army), d = heft(defenders(g, b));
      if (b.kind === 'siege') return a > d * 2 && d <= 3 && b.army.eli.reduce((x, y) => x + y, 0) > 1 ? o[1] ?? null : null;
      return a >= d * 0.9;
    }
    case 'retreat': {
      const b = q.about as Battle | undefined;
      if (!b || !o.includes(-1)) return o[0];
      const away = o.find((x) => x !== -1) as number | undefined;
      return away !== undefined && heft(b.army) > heft(defenders(g, b)) * 1.6 && !freeHaven(g, b.to) ? away : -1;
    }
    case 'hunt_casualty': {
      const damage = q.about as number;
      return companions(g).length && damage >= 2 && (g.corruption + damage > 5 || g.mordor >= 0) ? 'random' : 'ring';
    }
    case 'revealed_at': return (o as { to: number; strongholds: number }[]).reduce((a, b) => (ROAD[b.to]! + 2 * b.strongholds < ROAD[a.to]! + 2 * a.strongholds ? b : a));
    case 'separated_to': return (o as number[]).reduce((a, b) => (haven(g, b) > haven(g, a) ? b : a));
    case 'hunt_card': return (q.about as { damage: number }).damage >= 1 ? o[o.length - 1] : -1;
    case 'combat_card': return -1;
    case 'heroic_death': case 'strip_card': return o[o.length - 1];
    case 'card_die': case 'card_nazgul': case 'next_card': return o[0];
    default: return o[0];
  }
}
/** How useful a Companion is in a place. */
const haven = (g: Game, r: number): number =>
  (freeHaven(g, r) && !g.siege[r] ? 2 + (g.act[NAT[r]!] ? 0 : 3) : 0) + Math.min(3, unitsAt(g, FP, r)) * 0.5 + (r === FANGORN ? 0.5 : 0);

// ---- trying things out ------------------------------------------------------------------------------------------
/** Shuffle everything this side cannot see. In place, because running rules may already hold these lists. */
export function blindfold(g: Game, side: Side, seed: number): void {
  g.seed = seed;
  const o = other(side);
  for (const p of [0, 1] as const) {
    shuffle(g, g.piles[side][p].sort((a, b) => a - b));
    const mine = g.hands[o].map((c, i) => [c, i] as const).filter(([c]) => pileOf(c) === p), pile = g.piles[o][p];
    // Sorted first, so that where a card really is cannot tip the scales.
    const all = shuffle(g, [...mine.map(([c]) => c), ...pile].sort((a, b) => a - b));
    for (const [, i] of mine) g.hands[o][i] = all.pop()!;
    for (let i = 0; i < pile.length; i++) pile[i] = all[i]!;
  }
}
function finish(g: Game, rules: Rules<unknown>, s: IteratorResult<Ask, unknown>): void {
  while (!s.done) s = rules.next(s.value.type === 'pick' ? quick(s.value, g) : chance(g, s.value));
}

export interface Level {
  /** Try-outs per move when dice or cards are involved. */
  samples: number;
  /** Points of random error added to each score: a weaker player. */
  noise: number;
}
export const FULL: Level = { samples: 6, noise: 0 };
/** Difficulty: the same rules and the same dice, but an easier Shadow misjudges how good its moves are. */
/** The Free Peoples can be played in three ways, about equally strong. Which one you meet is the luck of the draw. */
const STEADY: Mind = {
  weights: { race: 25, revealed: 1, shield: 0, stalker: 1, huntDice: 1, vp: 5, threat: 3, grip: 5, siege: 4, freeVp: -20, freeThreat: -4, freeGrip: -4, shadowRegular: 0.3, shadowElite: 0.6, nazgul: 0.6, freeRegular: -0.7, freeElite: -1.2, freeLeader: -0.5, isengard: 3, sauron: 3, southrons: 3, shadowWar: 4, freeSteps: -1, freeActive: -1, freeWar: -2, saruman: 10, witchKing: 10, mouth: 10, aragorn: -9, gandalfWhite: -9, abroad: -0.5, shadowHand: 1, freeHand: -1, shadowTable: 2, freeTable: -2, shadowTiles: 3, freeTiles: -3, shadowRings: 2, freeRings: -3 },
  habits: { decay: 0.7, walls: 2, conquest: 0.7, pace: 1.5, doubt: 3, huntDice: 2, mordorDice: 2, willCost: 2, flexCost: 0.5, ringCost: 4, hurry: 0, raid: 0.001 },
};
export const STYLES: readonly { name: string; does: string; mind: Mind }[] = [
  { name: 'The Wanderer', does: 'steady on the road, careful with the Ring', mind: STEADY },
  { name: 'The Swift', does: 'runs for Mount Doom', mind: { weights: STEADY.weights, habits: { ...STEADY.habits, hurry: 5 } } },
  { name: 'The Captain', does: 'takes the war to the Shadow', mind: MINDS[0] },
];
export type Skill = 'easy' | 'normal' | 'hard';
export const SKILLS: Record<Skill, Level> = { easy: { samples: 2, noise: 14 }, normal: { samples: 5, noise: 2.5 }, hard: FULL };
export interface Player {
  decide(q: Pick, g: Game): unknown;
  /** Every question and its answer, for both sides. */
  heard?(q: Ask, a: unknown): void;
  /** A side is about to carry out an action. */
  begin?(start: Game, who: Side, choice: Choice): void;
}

const RANDOM_ACTS = new Set<Act['a']>(['attack', 'walk', 'card']);
/** Companions could go nearly anywhere: look only at places with a use. */
const worthGoing = (g: Game, to: number) => haven(g, to) >= 2 || to === FANGORN;

export function bot(side: Side, seed = 1, level: Level = FULL, mind: Mind = MINDS[side]): Player {
  const w = mind.habits, packed = pack(mind.weights);
  const sign = side === SH ? 1 : -1;
  let salt = seed;
  const next = () => (salt = (Math.imul(salt, 1103515245) + 12345) | 0);
  const wobble = () => (level.noise ? ((next() >>> 8) % 2001 / 1000 - 1) * level.noise : 0);
  const worth = (g: Game) => sign * score(g, packed, w);
  /** The action now being carried out: how it began, and every answer since. */
  let now: { start: Game; side: Side; choice: Choice; said: unknown[]; turn: number; theirCard: number } | null = null;

  const tryChoice = (g: Game, c: Choice, times: number, seeds: readonly number[]): number => {
    let sum = 0;
    for (let k = 0; k < times; k++) {
      const h = clone(g);
      blindfold(h, side, seeds[k]!);
      const rules = take(h, side, c);
      finish(h, rules, rules.next());
      sum += worth(h);
    }
    return sum / times;
  };
  const dieCost = (d: Face) => (d === 'will' ? w.willCost : d === 'muster_army' ? w.flexCost : 0);

  function act(q: Pick, g: Game): Choice {
    const seeds = Array.from({ length: level.samples }, next);
    // Each action once, with the cheapest die that allows it.
    const best = new Map<Act, Choice & { do: 'die' }>();
    let pass: Choice | null = null;
    for (const c of q.options as Choice[]) {
      if (c.do === 'pass') pass = c;
      if (c.do !== 'die' || (c.act.a === 'separate' && !worthGoing(g, c.act.to)) || (c.act.a === 'companions' && !worthGoing(g, c.act.groups[0]!.to))) continue;
      const old = best.get(c.act);
      if (!old || dieCost(c.die) < dieCost(old.die)) best.set(c.act, c);
    }
    const base = worth(g);
    let top: Choice | null = null, value = -Infinity;
    const scored: { c: Choice & { do: 'die' }; v: number }[] = [];
    for (const c of best.values()) {
      const v = (c.act.a === 'skip' ? base : tryChoice(g, c, RANDOM_ACTS.has(c.act.a) ? level.samples : 1, seeds)) - dieCost(c.die) + (c.act.a === 'walk' || c.act.a === 'hide' ? w.hurry : 0) + wobble();
      scored.push({ c, v });
      if (v > value) { value = v; top = c; }
    }
    // Waiting costs nothing, but the die may still do something later.
    if (pass && base + 0.5 > value) { top = pass; value = base + 0.5; }
    // An Army die moves a second army too.
    if (top?.do === 'die' && top.act.a === 'march' && top.die !== 'character') {
      const first = top, m = first.act as Extract<Act, { a: 'march' }>;
      const more = scored.filter((x) => x.c.act.a === 'march' && x.c !== first && (x.c.act.moves[0]!.from !== m.moves[0]!.from) && x.v > base - 1).sort((a, b) => b.v - a.v).slice(0, 10);
      const legal = new Set(more);
      for (const x of legal) {
        const pair: Choice = { do: 'die', die: first.die, act: { a: 'march', moves: [m.moves[0]!, (x.c.act as typeof m).moves[0]!] } };
        const to = m.moves[0]!.to, second = (x.c.act as typeof m).moves[0]!;
        if (to === second.to && unitsAt(g, side, to) + stackUnits(m.moves[0]!.army) + stackUnits(second.army) > 10) continue;
        if (second.to === m.moves[0]!.from && unitsAt(g, side, second.to) - stackUnits(m.moves[0]!.army) + stackUnits(second.army) > 10) continue;
        const v = tryChoice(g, pair, 1, seeds) - dieCost(first.die);
        if (v > value + 0.01) { value = v; top = pair; }
      }
    }
    // Would a different die be worth an Elven Ring?
    const rings = (q.options as Choice[]).filter((c) => c.do === 'ring');
    if (rings.length) {
      let gain = w.ringCost, pick: Choice | null = null;
      for (const to of new Set(rings.map((c) => (c.do === 'ring' ? c.to : 'eye')))) {
        if (to === 'eye') continue;
        const h = clone(g); h.dice[side] = [to];
        // Give up the die whose own best use is worth least.
        const uses = (d: Face) => Math.max(base, ...scored.filter((x) => x.c.die === d).map((x) => x.v));
        const from = [...new Set(g.dice[side])].reduce((a, b) => (uses(b) < uses(a) ? b : a));
        const c = rings.find((x) => x.do === 'ring' && x.die === from && x.to === to);
        if (!c) continue;
        for (const x of choices(h, side)) {
          if (x.do !== 'die' || x.act.a === 'separate' || x.act.a === 'companions' || best.has(x.act)) continue;
          if (!['walk', 'attack', 'minion', 'hide', 'card'].includes(x.act.a)) continue;
          const v = tryChoice(h, x, RANDOM_ACTS.has(x.act.a) ? level.samples : 1, seeds) + wobble();
          if (v - value > gain) { gain = v - value; pick = c; }
        }
      }
      if (pick) return pick;
    }
    return top ?? (q.options[0] as Choice);
  }

  /** Decide something in the middle of an action, by playing the action again up to here on a copy. */
  function middle(q: Pick): unknown {
    if (!now) return undefined;
    let options = q.options;
    if (q.why === 'card_companions') options = options.filter((x) => x === null || typeof x === 'number' || worthGoing(now!.start, (x as { to: number }).to));
    if (!options.length) options = q.options;
    if (options.length > 60) { const step = options.length / 60; options = Array.from({ length: 60 }, (_, i) => options[Math.floor(i * step)]!); }
    const times = options.length > 12 ? Math.min(2, level.samples) : level.samples, seeds = Array.from({ length: times }, next);
    let top: unknown, value = -Infinity;
    for (const x of options) {
      let sum = 0;
      for (const s of seeds) {
        const h = clone(now.start), rules = take(h, now.side, now.choice);
        let r = rules.next();
        // The enemy's Combat card lies face down: only its deck is known, so stop short of it and guess.
        const facing = q.why === 'combat_card' ? (q.about as { facing: number }).facing : -1;
        const known = facing >= 0 ? now.theirCard : now.said.length;
        for (let i = 0; i < known; i++) { if (r.done) return undefined; r = rules.next(now.said[i]); }
        if (r.done) return undefined;
        blindfold(h, side, s);
        if (facing >= 0) {
          // Any unseen card of that deck that fits the battle, and not the ones really in the other hand.
          const o = other(side), { battle } = (r.value as Pick).about as { battle: Battle };
          const guess = [...h.hands[o], ...h.piles[o][facing as 0 | 1]].filter((c) => pileOf(c) === facing && combatFits(h, battle, o, CARDS[o][c]!.combat, false));
          r = rules.next(guess.length ? guess[(s >>> 8) % guess.length] : -1);
          while (!r.done && !(r.value.type === 'pick' && r.value.why === 'combat_card' && r.value.side === side)) r = rules.next(r.value.type === 'pick' ? quick(r.value, h) : chance(h, r.value));
          if (r.done) return undefined;
        }
        finish(h, rules, rules.next(x));
        sum += worth(h);
      }
      const v = sum / times + wobble();
      if (v > value) { value = v; top = x; }
    }
    return top;
  }

  return {
    heard(q, a) {
      if (q.type === 'pick' && q.why === 'action') return; // begin() takes care of this one
      if (!now) return;
      if (q.type === 'pick' && q.why === 'combat_card' && q.side !== side) now.theirCard = now.said.length;
      now.said.push(a);
    },
    decide(q, g) {
      switch (q.why) {
        case 'action': return act(q, g);
        case 'casualty': case 'discard': case 'lose_card': case 'guide': return quick(q, g);
        case 'hunt_dice': {
          // Hunt hard when the Ring is the danger; keep the dice for war when armies are.
          features(g, w);
          const danger = CHANCE.ring / (CHANCE.ring + CHANCE.storm + 0.02);
          const want = Math.round(g.mordor >= 0 ? w.mordorDice : 1 + (w.huntDice - 1) * Math.min(1, danger * 1.25));
          return (q.options as number[]).reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
        }
        case 'enter_mordor': return true;
        case 'declare': {
          let top = -1, value = worth(g) + 0.5;
          for (const r of new Set(q.options as number[])) if (r >= 0 && (freeHaven(g, r) || r === MORANNON || r === MINAS_MORGUL)) {
            const h = clone(g); blindfold(h, side, next());
            const rules = declare(h, r); finish(h, rules, rules.next());
            if (canEnterMordor(h)) enterMordor(h);
            const v = worth(h) + (h.mordor >= 0 ? 8 : 0);
            if (v > value) { value = v; top = r; }
          }
          return top;
        }
        default: return (now && now.turn === g.turn ? middle(q) : undefined) ?? quick(q, g);
      }
    },
    begin(start, who, choice) { now = { start: clone(start), side: who, choice, said: [], turn: start.turn, theirCard: 0 }; },
  };
}

/** What a choice might lead to: one guess, with everything hidden shuffled first. */
export function preview(g: Game, side: Side, c: Choice, seed: number): Game {
  const h = clone(g);
  blindfold(h, side, seed);
  const rules = take(h, side, c);
  finish(h, rules, rules.next());
  return h;
}

/** Someone who plays any legal move. */
export function randomPlayer(seed: number): Player {
  let s = seed;
  return { decide(q) { s = (Math.imul(s, 1103515245) + 12345) | 0; return q.options[(s >>> 8) % q.options.length]; } };
}

/** Play a whole game between two players. */
export function match(g: Game, players: readonly [Player, Player], maxTurns = 40): Game {
  const rules = play(g, maxTurns);
  let s = rules.next();
  while (!s.done) {
    const q = s.value;
    let a: unknown;
    if (q.type === 'pick') {
      a = players[q.side].decide(q, g);
      if (q.why === 'action') for (const p of players) p.begin?.(g, q.side, a as Choice);
    } else a = chance(g, q);
    for (const p of players) p.heard?.(q, a);
    s = rules.next(a);
  }
  return g;
}
