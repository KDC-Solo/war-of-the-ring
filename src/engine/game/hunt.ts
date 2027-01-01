// The Fellowship's journey and the Hunt for the Ring (rulebook pages 36-43).

import { blind, pick, rollDice, type Rules } from './ask';
import { ADJ, CITY, FP, HOME, MINAS_MORGUL, MORANNON, MORIA, NAT, RN, SET, SH } from './board';
import { AXE_AND_BOW, BALROG, CREBAIN, HORN_OF_GONDOR, LAST_BATTLE, MITHRIL_COAT, WIZARDS_STAFF, WORN_WITH_SORROW, pileOf } from './cardlist';
import { useTable } from './hand';
import {
  ASIDE, CHARACTERS, DRAWN, FOR_MORDOR, GANDALF_WHITE, GONE, IN_POOL, MERRY, PIPPIN, TILES, WITCH_KING,
  activate, companions, corrupt, nazgulAt, offTable, onTable, strongholdOf, unitsAt, win, type Game,
} from './state';

/** The Guide when every Companion has gone. */
export const GOLLUM = -1;

// ---- Companions on the map ---------------------------------------------------------------------
/** Regions a group can reach in `steps`. Strongholds of the Shadow end a move, sieges cannot be crossed
 *  (some cards let a move end in one). */
export function reach(g: Game, from: number, steps: number, intoSiege = false): number[] {
  const seen = new Uint8Array(RN); seen[from] = 1;
  const out = [from];
  if (g.siege[from] && g.ctrl[from] === FP) return out;
  let edge = [from];
  for (let s = 0; s < steps && edge.length; s++) {
    const next: number[] = [];
    for (const x of edge) for (const y of ADJ[x]!) {
      const shut = g.siege[y] && g.ctrl[y] === FP;
      if (seen[y] || (shut && !intoSiege)) continue;
      seen[y] = 1; out.push(y);
      if (shut) continue;
      if (!strongholdOf(g, SH, y)) next.push(y);
    }
    edge = next;
  }
  return out;
}
/** How far a group of Companions can travel: Gandalf the White rides Shadowfax alone or with one Hobbit. */
export function groupLevel(chars: readonly number[]): number {
  if (chars.includes(GANDALF_WHITE) && chars.every((i) => i === GANDALF_WHITE || i === MERRY || i === PIPPIN) && chars.length <= 2) return 4;
  return Math.max(0, ...chars.map((i) => CHARACTERS[i]!.level));
}
/** Put Companions in a region at the end of a move, waking its nation. */
export function placeCompanions(g: Game, chars: readonly number[], r: number): void {
  for (const i of chars) g.chr[i] = r;
  const n = NAT[r]!;
  if (n >= 0 && n < 5 && SET[r]! >= CITY && g.ctrl[r] === FP && chars.some((i) => CHARACTERS[i]!.wakes.includes(n))) activate(g, n, 'companion', r);
}
export const separateReach = (g: Game, chars: readonly number[]): number[] => reach(g, g.region, g.progress + groupLevel(chars));

/** The Companions who may lead: those with the highest Level. */
export function guideOptions(g: Game): number[] {
  const inside = companions(g), top = Math.max(0, ...inside.map((i) => CHARACTERS[i]!.level));
  return inside.length ? inside.filter((i) => CHARACTERS[i]!.level === top) : [GOLLUM];
}
/** Someone has left the Fellowship: the Free Peoples may name a new Guide. */
export function* newGuide(g: Game): Rules {
  g.guide = yield* pick(FP, 'guide', guideOptions(g));
}

/** A Companion slips away from the Fellowship (in Mordor there is nowhere to go). */
export function* leave(g: Game, i: number): Rules {
  if (g.mordor >= 0) g.chr[i] = GONE;
  else placeCompanions(g, [i], yield* pick(FP, 'separated_to', separateReach(g, [i]), i));
}
/** A Companion in the Fellowship is eliminated. Merry and Pippin are taken alive, and turn up on the map. */
export function* loseCompanion(g: Game, i: number): Rules {
  if (i === MERRY || i === PIPPIN) yield* leave(g, i); else g.chr[i] = GONE;
  yield* newGuide(g);
}

// ---- moving, declaring and revealing -------------------------------------------------------------
export interface Journey { to: number; strongholds: number; moria: boolean }
/** Places the Ring-bearers can have reached, by the kindest road: past the fewest Shadow Strongholds,
 *  and around Moria while the Balrog waits there. When `declared`, only the Balrog matters. */
export function journeys(g: Game, declared = false): Journey[] {
  const balrog = onTable(g, SH, BALROG);
  const pain = (j: Journey) => (declared ? 0 : j.strongholds) + (balrog && j.moria ? 1 : 0);
  const cost = (r: number) => (strongholdOf(g, SH, r) ? 1 : 0);
  const start: Journey = { to: g.region, strongholds: cost(g.region), moria: false };
  const best = new Map<number, Journey>([[g.region, start]]);
  let edge = [start];
  for (let s = 0; s < g.progress; s++) {
    const next = new Map<number, Journey>();
    for (const x of edge) for (const y of ADJ[x.to]!) {
      const j = { to: y, strongholds: x.strongholds + cost(y), moria: x.moria || x.to === MORIA || y === MORIA };
      const old = best.get(y);
      if (!old || pain(j) < pain(old)) { best.set(y, j); next.set(y, j); }
    }
    edge = [...next.values()];
  }
  return [...best.values()];
}
export const freeHaven = (g: Game, r: number): boolean => SET[r]! >= CITY && g.ctrl[r] === FP;

/** The Free Peoples declare where the Fellowship is. */
export function* declare(g: Game, r: number): Rules {
  const road = journeys(g, true).find((j) => j.to === r)!;
  g.region = r; g.progress = 0;
  offTable(g, FP, LAST_BATTLE);
  if (freeHaven(g, r)) {
    activate(g, NAT[r]!, 'declared', r);
    if (HOME[r] === FP) { offTable(g, SH, CREBAIN); offTable(g, SH, WORN_WITH_SORROW); }
    corrupt(g, -1);
  }
  if (road.moria && (yield* useTable(g, SH, BALROG))) yield* drawTile(g, 0, { skip: 'eyes', quiet: freeHaven(g, r) });
}

/** The Fellowship has been found: the Ring-bearers must appear on the map. */
export function* reveal(g: Game): Rules {
  g.hidden = false;
  offTable(g, FP, LAST_BATTLE);
  if (g.mordor >= 0) return;
  const all = journeys(g);
  const allowed = g.progress === 0 ? all : all.filter((j) => !freeHaven(g, j.to));
  const j = yield* pick(FP, 'revealed_at', allowed.length ? allowed : all);
  g.region = j.to; g.progress = 0;
  if (j.moria && (yield* useTable(g, SH, BALROG))) yield* drawTile(g, 0, { skip: 'eyes' });
  for (let k = 0; k < j.strongholds && g.winner < 0; k++) yield* drawTile(g, 0);
}

export const canEnterMordor = (g: Game): boolean => g.mordor < 0 && (g.region === MORANNON || g.region === MINAS_MORGUL);
export function enterMordor(g: Game): void {
  g.mordor = 0; g.progress = 0;
  TILES.forEach((t, i) => {
    if ((t.kind === 'standard' && t.value === 'eye' && g.tile[i] === DRAWN) || g.tile[i] === FOR_MORDOR) g.tile[i] = IN_POOL;
  });
}
/** A card brings a special tile into the game. */
export function addSpecialTile(g: Game, i: number): void { if (g.tile[i] === ASIDE) g.tile[i] = g.mordor >= 0 ? IN_POOL : FOR_MORDOR; }

// ---- the Hunt ----------------------------------------------------------------------------------------
/** Hunt dice the Shadow may roll again, for its servants near the Ring-bearers. */
export const huntRerolls = (g: Game): number =>
  (strongholdOf(g, SH, g.region) ? 1 : 0) + (unitsAt(g, SH, g.region) > 0 ? 1 : 0) + (nazgulAt(g, g.region) > 0 || g.chr[WITCH_KING] === g.region ? 1 : 0);

/** Take one tile out of the pool. */
export function* pullTile(g: Game): Rules<number> {
  const inPool = () => [...g.tile.keys()].filter((i) => g.tile[i] === IN_POOL);
  if (!inPool().length) TILES.forEach((t, i) => { if (t.kind === 'standard' && g.tile[i] === DRAWN) g.tile[i] = IN_POOL; });
  const i = yield* blind('tile', inPool());
  g.tile[i] = DRAWN;
  return i;
}

export interface Draw {
  /** Cards that throw some tiles away without effect. */
  skip?: 'eyes' | 'eyes_and_gifts';
  /** Ignore a Reveal icon: the Fellowship was declared in a haven. */
  quiet?: boolean;
  /** Isildur's Bane: nothing can soften the damage. */
  bare?: boolean;
  /** Foul Thing from the Deep: damage must take a random Companion. */
  beast?: boolean;
}

/** Draw a Hunt tile and deal with it. Answers whether the tile stops the Fellowship on the Mordor Track. */
export function* drawTile(g: Game, eye: number, how: Draw = {}): Rules<boolean> {
  if (g.winner >= 0 || (yield* useTable(g, FP, WIZARDS_STAFF))) return false;
  let i = yield* pullTile(g), t = TILES[i]!;
  if (how.skip && (t.value === 'eye' || (how.skip === 'eyes_and_gifts' && t.kind === 'fellowship'))) return false;
  const worth = function* (): Rules<number> {
    return t.value === 'eye' ? eye : t.value === 'die' ? (yield* rollDice(SH, 1, 'tile'))[0]! : t.value;
  };
  let damage = yield* worth();

  // The Free Peoples may use one card from the table.
  if (!how.bare) {
    const cards = [MITHRIL_COAT, ...(damage > 0 ? [AXE_AND_BOW, HORN_OF_GONDOR] : [])].filter((c) => onTable(g, FP, c));
    const used = cards.length && (damage > 0 || t.reveal || t.stop) ? yield* pick(FP, 'hunt_card', [-1, ...cards], { tile: i, damage }) : -1;
    if (used >= 0) offTable(g, FP, used);
    if (used === MITHRIL_COAT) {
      const first = i;
      i = yield* pullTile(g); t = TILES[i]!;
      g.tile[first] = IN_POOL;
      damage = yield* worth();
    } else if (used >= 0) damage--;
  }

  let found = t.reveal && g.hidden && !how.quiet && !(g.guide === GOLLUM && t.kind === 'standard' && t.value !== 'eye');
  if (damage < 0) { corrupt(g, damage); damage = 0; }

  let casualtyAsked = false;
  while (damage > 0 && !how.bare) {
    // The Guide first, and any new Guide straight away.
    if (g.guide === MERRY || g.guide === PIPPIN) {
      if (yield* pick(FP, 'guide_ability', [true, false], { guide: g.guide, damage })) {
        damage--;
        yield* leave(g, g.guide);
        yield* newGuide(g);
        continue;
      }
    } else if (g.guide === GOLLUM && g.hidden && !found && !how.quiet) {
      if (yield* pick(FP, 'guide_ability', [true, false], { guide: g.guide, damage })) { damage--; found = true; continue; }
    }
    const inside = companions(g);
    if (casualtyAsked || !inside.length) break;
    casualtyAsked = true;
    const loss = how.beast ? 'random' : yield* pick(FP, 'hunt_casualty', ['ring', 'guide', 'random'] as const, damage);
    if (loss === 'ring') break;
    const lost = loss === 'guide' ? g.guide : yield* blind('companion', inside);
    damage = Math.max(0, damage - CHARACTERS[lost]!.level);
    yield* loseCompanion(g, lost);
    if (onTable(g, SH, WORN_WITH_SORROW)) yield* stripCard(g);
  }
  if (damage > 0) corrupt(g, damage);
  if (found && g.winner < 0) yield* reveal(g);
  return t.stop;
}

/** The Shadow takes a Character card: one at random from the hand (-1), or one of its choice from the table. */
export function* stripCard(g: Game, handToo = true): Rules {
  const hand = g.hands[FP].filter((c) => pileOf(c) === 0), table = g.table[FP].filter((c) => pileOf(c) === 0);
  const from = yield* pick<number>(SH, 'strip_card', [-2, ...(handToo && hand.length ? [-1] : []), ...table]);
  if (from >= 0) offTable(g, FP, from);
  else if (from === -1) { const c = yield* blind('card', hand); g.hands[FP].splice(g.hands[FP].indexOf(c), 1); }
}

/** Roll to find the Fellowship, as after a move. */
export function* huntRoll(g: Game): Rules {
  if (g.huntSh === 0) return;
  const bonus = g.huntFp + ((yield* useTable(g, SH, CREBAIN)) ? 1 : 0);
  const hit = (d: number) => d > 1 && d + bonus >= 6;
  const dice = yield* rollDice(SH, Math.min(5, g.huntSh), 'hunt');
  let found = dice.filter(hit).length;
  found += (yield* rollDice(SH, Math.min(huntRerolls(g), dice.length - found), 'hunt_reroll')).filter(hit).length;
  if (found > 0) yield* drawTile(g, found);
}

/** What the next move of the Fellowship faces: dice, the lowest hit, re-rolls, and the chance of being found. */
export function nextHunt(g: Game): { dice: number; need: number; rerolls: number; chance: number } {
  const dice = Math.min(5, g.huntSh), need = Math.max(2, 6 - g.huntFp - (onTable(g, SH, CREBAIN) ? 1 : 0)), rerolls = Math.min(dice, huntRerolls(g));
  return { dice, need, rerolls, chance: 1 - ((need - 1) / 6) ** (dice + rerolls) };
}

/** Move the Fellowship one step, with the Hunt that follows. `byDie`: the die then joins the Hunt Box. */
export function* moveFellowship(g: Game, byDie = true): Rules {
  const spent = byDie && !onTable(g, FP, LAST_BATTLE) ? 1 : 0;
  if (g.mordor >= 0) {
    g.strove = true;
    const stop = yield* drawTile(g, g.huntSh + g.huntFp);
    g.huntFp += spent;
    if (!stop && g.winner < 0 && ++g.mordor >= 5) win(g, FP, 'ring');
    return;
  }
  g.progress = Math.min(12, g.progress + 1);
  yield* huntRoll(g);
  g.huntFp += spent;
}
