// The Fellowship's journey and the Hunt for the Ring (rulebook pages 36-43).

import { blind, pick, rollDice, type Rules } from './ask';
import { ADJ, CITY, FP, MINAS_MORGUL, MORANNON, NAT, RN, SET, SH } from './board';
import {
  ASIDE, CHARACTERS, DRAWN, FOR_MORDOR, GANDALF_WHITE, GONE, IN_POOL, MERRY, PIPPIN, TILES, WITCH_KING,
  companions, corrupt, nazgulAt, strongholdOf, unitsAt, win, type Game,
} from './state';

/** The Guide when every Companion has gone. */
export const GOLLUM = -1;

// ---- Companions on the map ---------------------------------------------------------------------
/** Regions a group can reach in `steps`. Strongholds of the Shadow end a move, sieges cannot be crossed. */
export function reach(g: Game, from: number, steps: number): number[] {
  const seen = new Uint8Array(RN); seen[from] = 1;
  const out = [from];
  if (g.siege[from] && g.ctrl[from] === FP) return out;
  let edge = [from];
  for (let s = 0; s < steps && edge.length; s++) {
    const next: number[] = [];
    for (const x of edge) for (const y of ADJ[x]!) {
      if (seen[y] || (g.siege[y] && g.ctrl[y] === FP)) continue;
      seen[y] = 1; out.push(y);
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
  if (n >= 0 && n < 5 && SET[r]! >= CITY && g.ctrl[r] === FP && chars.some((i) => CHARACTERS[i]!.wakes.includes(n))) g.act[n] = 1;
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

function* leave(g: Game, i: number): Rules {
  if (g.mordor >= 0) g.chr[i] = GONE;
  else placeCompanions(g, [i], yield* pick(FP, 'separated_to', separateReach(g, [i]), i));
}

// ---- moving, declaring and revealing -------------------------------------------------------------
/** Places the Ring-bearers can have reached, with the fewest Shadow Strongholds on the way there. */
export function journeys(g: Game): { to: number; strongholds: number }[] {
  const cost = (r: number) => (strongholdOf(g, SH, r) ? 1 : 0);
  const best = new Map<number, number>([[g.region, cost(g.region)]]);
  let edge = new Map(best);
  for (let s = 0; s < g.progress; s++) {
    const next = new Map<number, number>();
    for (const [x, c] of edge) for (const y of ADJ[x]!) {
      const t = c + cost(y);
      if (t < (best.get(y) ?? 99)) { best.set(y, t); next.set(y, t); }
    }
    edge = next;
  }
  return [...best].map(([to, strongholds]) => ({ to, strongholds }));
}
export const freeHaven = (g: Game, r: number): boolean => SET[r]! >= CITY && g.ctrl[r] === FP;

export function declareAt(g: Game, r: number): void {
  g.region = r; g.progress = 0;
  if (!freeHaven(g, r)) return;
  g.act[NAT[r]!] = 1;
  corrupt(g, -1);
}

/** The Fellowship has been found: the Ring-bearers must appear on the map. */
export function* reveal(g: Game): Rules {
  g.hidden = false;
  if (g.mordor >= 0) return;
  const all = journeys(g);
  const allowed = g.progress === 0 ? all : all.filter((j) => !freeHaven(g, j.to));
  const j = yield* pick(FP, 'revealed_at', allowed.length ? allowed : all);
  g.region = j.to; g.progress = 0;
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

/** Draw a Hunt tile and deal with it. Answers whether the tile stops the Fellowship on the Mordor Track. */
export function* drawTile(g: Game, eye: number): Rules<boolean> {
  let pool = [...g.tile.keys()].filter((i) => g.tile[i] === IN_POOL);
  if (!pool.length) {
    TILES.forEach((t, i) => { if (t.kind === 'standard' && g.tile[i] === DRAWN) g.tile[i] = IN_POOL; });
    pool = [...g.tile.keys()].filter((i) => g.tile[i] === IN_POOL);
  }
  const i = yield* blind('tile', pool), t = TILES[i]!;
  g.tile[i] = DRAWN;

  let damage = t.value === 'eye' ? eye : t.value === 'die' ? (yield* rollDice(SH, 1, 'tile'))[0]! : t.value;
  let found = t.reveal && g.hidden && !(g.guide === GOLLUM && t.kind === 'standard' && t.value !== 'eye');
  if (damage < 0) { corrupt(g, damage); damage = 0; }

  let casualtyAsked = false;
  while (damage > 0) {
    // The Guide first, and any new Guide straight away.
    if (g.guide === MERRY || g.guide === PIPPIN) {
      if (yield* pick(FP, 'guide_ability', [true, false], { guide: g.guide, damage })) {
        damage--;
        yield* leave(g, g.guide);
        yield* newGuide(g);
        continue;
      }
    } else if (g.guide === GOLLUM && g.hidden && !found) {
      if (yield* pick(FP, 'guide_ability', [true, false], { guide: g.guide, damage })) { damage--; found = true; continue; }
    }
    const inside = companions(g);
    if (casualtyAsked || !inside.length) break;
    casualtyAsked = true;
    const how = yield* pick(FP, 'hunt_casualty', ['ring', 'guide', 'random'] as const, damage);
    if (how === 'ring') break;
    const lost = how === 'guide' ? g.guide : yield* blind('companion', inside);
    damage = Math.max(0, damage - CHARACTERS[lost]!.level);
    // Merry and Pippin are taken alive, and turn up on the map.
    if (lost === MERRY || lost === PIPPIN) yield* leave(g, lost); else g.chr[lost] = GONE;
    yield* newGuide(g);
  }
  if (damage > 0) corrupt(g, damage);
  if (found && g.winner < 0) yield* reveal(g);
  return t.stop;
}

/** Move the Fellowship one step, with the Hunt that follows. `byDie`: the die then joins the Hunt Box. */
export function* moveFellowship(g: Game, byDie = true): Rules {
  if (g.mordor >= 0) {
    g.strove = true;
    const stop = yield* drawTile(g, g.huntSh + g.huntFp);
    if (byDie) g.huntFp++;
    if (!stop && g.winner < 0 && ++g.mordor >= 5) win(g, FP, 'ring');
    return;
  }
  g.progress = Math.min(12, g.progress + 1);
  const hit = (d: number) => d > 1 && d + g.huntFp >= 6;
  const dice = yield* rollDice(SH, Math.min(5, g.huntSh), 'hunt');
  let found = dice.filter(hit).length;
  found += (yield* rollDice(SH, Math.min(huntRerolls(g), dice.length - found), 'hunt_reroll')).filter(hit).length;
  if (found > 0) yield* drawTile(g, found);
  if (byDie) g.huntFp++;
}
