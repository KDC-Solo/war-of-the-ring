import { describe, expect, it } from 'vitest';
import { NATIONS } from '../regions';
import { ALL_FIGURES } from '../setup';
import { choiceProblem, choices, perform, problem, usedAs, type Act, type Choice } from './actions';
import { chance, run, type Ask, type Pick, type Rules } from './ask';
import { battle } from './battle';
import { DWARVES, ELVES, FP, GONDOR, HOME, ISENGARD, N, NATS, NORTH, ORTHANC, RN, ROHAN, SAURON, SET, SH, STRONGHOLD, at, type Side } from './board';
import { GOLLUM, declareAt, drawTile, enterMordor, journeys, moveFellowship, reach } from './hunt';
import {
  ARAGORN, BOROMIR, DRAWN, GANDALF, GANDALF_WHITE, GIMLI, GONE, IN_FELLOWSHIP, IN_POOL, LEGOLAS, MERRY, MOUTH, PIPPIN, SARUMAN, STRIDER, TILES, WITCH_KING,
  armyAt, atWar, clone, emptyStack, isFree, newGame, random, stackUnits, unitsAt, victoryPoints, type Game,
} from './state';
import { huntRange, play, pool, turn } from './turn';

/** Run rules with fixed dice and answers. Anything not given is rolled, or takes the first option. */
function go<T>(g: Game, rules: Rules<T>, given: { dice?: number[][]; tiles?: number[]; blind?: number[]; picks?: Partial<Record<Pick['why'], unknown[]>> } = {}): { result: T; asked: Ask[] } {
  const asked: Ask[] = [];
  let s = rules.next();
  while (!s.done) {
    const q = s.value; asked.push(q);
    let a: unknown;
    if (q.type === 'pick') { const l = given.picks?.[q.why]; a = l?.length ? l.shift() : q.options[0]; }
    else if (q.type === 'dice') { a = given.dice?.shift() ?? chance(g, q); expect(a).toHaveLength(q.count); }
    else if (q.type === 'blind') a = (q.why === 'tile' ? given.tiles : given.blind)?.shift() ?? chance(g, q);
    else a = chance(g, q);
    s = rules.next(a);
  }
  return { result: s.value, asked };
}
const i = (n: number, id: string) => n * RN + at(id);
const tile = (value: number | string, reveal = false, kind = 'standard') => TILES.findIndex((t) => t.value === value && t.reveal === reveal && t.kind === kind);
/** An empty board, so that each test sets out only what it needs. */
function bare(): Game {
  const g = newGame(1);
  for (let n = 0; n < N; n++) for (let r = 0; r < RN; r++) {
    const k = n * RN + r;
    g.resR[n]! += g.reg[k]!; g.resE[n]! += g.eli[k]!; g.resL[n]! += g.ldr[k]!;
    g.reg[k] = g.eli[k] = g.ldr[k] = 0;
  }
  return g;
}
function put(g: Game, n: number, id: string, reg: number, eli = 0, ldr = 0) {
  g.reg[i(n, id)]! += reg; g.eli[i(n, id)]! += eli; g.ldr[i(n, id)]! += ldr;
  g.resR[n]! -= reg; g.resE[n]! -= eli; g.resL[n]! -= ldr;
}
const war = (g: Game, ...ns: number[]) => ns.forEach((n) => { g.pol[n] = 3; g.act[n] = 1; });
const attack = (g: Game, side: Side, from: string, to: string) => battle(g, side, at(from), at(to), armyAt(g, side, at(from)));

/** Everything that must be true of any position. */
function check(g: Game) {
  const bad = (what: string) => { throw new Error(`Turn ${g.turn}: ${what}`); };
  NATIONS.forEach((name, n) => {
    let reg = g.resR[n]! + g.deadR[n]!, eli = g.resE[n]! + g.deadE[n]!, ldr = g.resL[n]! + g.deadL[n]!;
    for (let r = 0; r < RN; r++) { reg += g.reg[n * RN + r]!; eli += g.eli[n * RN + r]!; ldr += g.ldr[n * RN + r]!; }
    const all = ALL_FIGURES[name];
    if (reg !== all.regular || eli !== all.elite || ldr !== all.leader) bad(`${name} has ${reg}/${eli}/${ldr} figures`);
    if (g.pol[n] === 3 && !g.act[n]) bad(`${name} is At War but passive`);
  });
  for (let r = 0; r < RN; r++) {
    const f = unitsAt(g, FP, r), s = unitsAt(g, SH, r);
    if (Math.max(f, s) > 10) bad(`too many units in ${r}`);
    if (g.siege[r]) {
      if (SET[r] !== STRONGHOLD || !f || !s) bad(`impossible siege in ${r}`);
      if ((g.ctrl[r] === FP ? f : s) > 5) bad(`too many under siege in ${r}`);
    } else {
      if (f && s) bad(`two armies in ${r}`);
      if ((f && g.ctrl[r] === SH) || (s && g.ctrl[r] === FP)) bad(`settlement ${r} not taken`);
    }
    if (!f) for (const n of NATS[FP]) if (g.ldr[n * RN + r]) bad(`lone Leader in ${r}`);
    if ((g.ctrl[r] === -1) !== (HOME[r] === -1)) bad(`wrong control in ${r}`);
  }
}

describe('whole games', () => {
  it('stay within the rules, whatever the players do', () => {
    const wins = [0, 0];
    for (let seed = 1; seed <= 25; seed++) {
      const g = newGame(seed), own = clone(g);
      run(g, play(g, 40), (q) => {
        const o = q.options;
        if (q.why === 'action') {
          check(g);
          const wrong = (o as Choice[]).find((c) => choiceProblem(g, q.side, c));
          if (wrong) throw new Error(`${JSON.stringify(wrong)}: ${choiceProblem(g, q.side, wrong)}`);
          // Fighting and walking are rare in a random list, so ask for them more often.
          const bold = (o as Choice[]).filter((c) => c.do === 'die' && (c.act.a === 'attack' || c.act.a === 'walk' || c.act.a === 'hide'));
          if (bold.length && random(own) < 0.5) return bold[Math.floor(random(own) * bold.length)];
        }
        return o[Math.floor(random(own) * o.length)];
      });
      check(g);
      if (g.winner >= 0) wins[g.winner]!++;
    }
    expect(wins[0]! + wins[1]!).toBeGreaterThan(5);
  });
  it('are the same when replayed from the same seed', () => {
    const one = () => { const g = newGame(7); run(g, play(g, 5), (q) => q.options[q.options.length >> 1]); return g; };
    expect(one()).toEqual(one());
  });
});

describe('setup and dice', () => {
  it('starts with 4 and 7 dice and gains one for each great character', () => {
    const g = newGame(1);
    expect([pool(g, FP), pool(g, SH)]).toEqual([4, 7]);
    g.chr[ARAGORN] = g.chr[GANDALF_WHITE] = at('pelargir');
    g.chr[SARUMAN] = g.chr[WITCH_KING] = g.chr[MOUTH] = ORTHANC;
    expect([pool(g, FP), pool(g, SH)]).toEqual([6, 10]);
  });
  it('limits the Hunt dice to the Companions left, but always allows one', () => {
    const g = newGame(1);
    expect(huntRange(g, false)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    for (let c = 0; c <= PIPPIN; c++) g.chr[c] = GONE;
    expect(huntRange(g, true)).toEqual([1]);
  });
  it('knows what each die can do', () => {
    const g = newGame(1);
    const one: Act = { a: 'march', moves: [{ from: at('morannon'), to: at('dagorlad'), army: { ...emptyStack(), reg: [0, 0, 0, 0, 0, 0, 1, 0] } }] };
    expect(usedAs(g, SH, 'army', one)).toBe('army');
    expect(usedAs(g, SH, 'character', one)).toBeNull();
    expect(usedAs(g, SH, 'muster', one)).toBeNull();
    g.chr[MOUTH] = at('barad_dur');
    expect(usedAs(g, SH, 'muster', one)).toBe('messenger');
    expect(usedAs(g, FP, 'event', { a: 'hide' })).toBeNull();
    g.guide = STRIDER;
    expect(usedAs(g, FP, 'event', { a: 'hide' })).toBe('any');
    expect(usedAs(g, FP, 'will', { a: 'walk' })).toBe('character');
  });
  it('lets only the player with fewer dice pass, and passes a used Ring to the Shadow', () => {
    const g = newGame(1);
    g.dice = [['event'], ['army', 'army']];
    expect(choiceProblem(g, FP, { do: 'pass' })).toBeNull();
    expect(choiceProblem(g, SH, { do: 'pass' })).not.toBeNull();
    expect(choiceProblem(g, FP, { do: 'ring', die: 'event', to: 'will' })).not.toBeNull();
    expect(choiceProblem(g, SH, { do: 'ring', die: 'army', to: 'eye' })).not.toBeNull();
    g.rings = [2, 1];
    expect(choiceProblem(g, SH, { do: 'ring', die: 'army', to: 'eye' })).toBeNull();
  });
});

describe('armies', () => {
  it('stay home until their nation is At War', () => {
    const g = bare(); put(g, ROHAN, 'edoras', 2);
    const army = armyAt(g, FP, at('edoras'));
    const to = (id: string): Act => ({ a: 'march', moves: [{ from: at('edoras'), to: at(id), army }] });
    expect(problem(g, FP, to('westemnet'))).toBeNull();
    put(g, ROHAN, 'helms_deep', 1); put(g, SAURON, 'westemnet', 1);
    expect(problem(g, FP, to('westemnet'))).toMatch(/way/);
    expect(problem(g, FP, { a: 'attack', from: at('edoras'), to: at('westemnet'), army })).toMatch(/At War/);
    war(g, ROHAN);
    expect(problem(g, FP, { a: 'attack', from: at('edoras'), to: at('westemnet'), army })).toBeNull();
  });
  it('take an empty settlement: it wakes and alarms the nation and scores', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'osgiliath', 3);
    const before = g.pol[GONDOR]!;
    go(g, perform(g, SH, { a: 'march', moves: [{ from: at('osgiliath'), to: at('minas_tirith'), army: armyAt(g, SH, at('osgiliath')) }] }));
    expect(victoryPoints(g, SH)).toBe(2);
    expect([g.act[GONDOR], g.pol[GONDOR]]).toEqual([1, before + 1]);
    expect(isFree(g, FP, at('minas_tirith'))).toBe(false);
  });
  it('come in only in free settlements of a nation At War, in two different places', () => {
    const g = bare();
    const r = (figure: 'regular' | 'elite' | 'leader', nation: number, id: string) => ({ figure, nation, region: at(id) });
    expect(problem(g, SH, { a: 'recruit', list: [r('elite', SAURON, 'barad_dur')] })).toMatch(/At War/);
    war(g, SAURON, GONDOR);
    expect(problem(g, SH, { a: 'recruit', list: [r('elite', SAURON, 'barad_dur')] })).toBeNull();
    expect(problem(g, SH, { a: 'recruit', list: [r('leader', SAURON, 'dol_guldur'), r('regular', SAURON, 'moria')] })).toBeNull();
    expect(problem(g, SH, { a: 'recruit', list: [r('regular', SAURON, 'moria'), r('regular', SAURON, 'moria')] })).toMatch(/different/);
    expect(problem(g, FP, { a: 'recruit', list: [r('leader', GONDOR, 'pelargir')] })).toMatch(/army/);
    g.ctrl[at('pelargir')] = SH;
    expect(problem(g, FP, { a: 'recruit', list: [r('regular', GONDOR, 'pelargir')] })).toMatch(/free/);
  });
});

describe('battles', () => {
  it('need sixes in the first round against a City or a Fortification', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'dagorlad', 5); put(g, GONDOR, 'osgiliath', 2);
    // Dagorlad does not matter here: only the target's fort does.
    const { result } = go(g, battle(g, SH, at('dagorlad'), at('osgiliath'), armyAt(g, SH, at('dagorlad'))), { dice: [[5, 5, 5, 5, 5], [1, 1], [5, 5, 1, 1, 1], [1, 1]] });
    expect(result.round).toBe(2);
    expect(unitsAt(g, SH, at('osgiliath'))).toBe(5);
    expect(g.deadR[GONDOR]).toBe(2);
  });
  it('let leaders roll misses again, and both sides lose units together', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'dagorlad', 2, 0, 1); put(g, NORTH, 'noman_lands', 1, 0, 1);
    const { result } = go(g, attack(g, SH, 'dagorlad', 'noman_lands'), { dice: [[1, 2], [6], [1], [5]] });
    expect(result.round).toBe(1);
    expect([g.deadR[NORTH], g.deadL[NORTH]]).toEqual([1, 1]);
    expect(unitsAt(g, SH, at('noman_lands'))).toBe(1);
    expect([g.act[NORTH]]).toEqual([1]);
  });
  it('turn a hit Elite into a Regular, or lose it for two hits', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'dagorlad', 0, 2); put(g, NORTH, 'noman_lands', 5);
    go(g, attack(g, SH, 'dagorlad', 'noman_lands'), { dice: [[1, 1], [6, 6, 6, 1, 1]], picks: { casualty: [{ nation: SAURON, how: 'elite' }, { nation: SAURON, how: 'reduce' }], press_on: [false] } });
    expect([g.reg[i(SAURON, 'dagorlad')], g.eli[i(SAURON, 'dagorlad')], g.resE[SAURON]]).toEqual([1, 0, 6]);
  });
  it('begin a siege when the defenders fall back, with five units at most', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'osgiliath', 6); put(g, GONDOR, 'minas_tirith', 7);
    const { asked } = go(g, attack(g, SH, 'osgiliath', 'minas_tirith'));
    expect(asked.some((q) => q.type === 'dice')).toBe(false);
    expect(g.siege[at('minas_tirith')]).toBe(1);
    expect(unitsAt(g, FP, at('minas_tirith'))).toBe(5);
    expect(victoryPoints(g, SH)).toBe(0);
    check(g);
    // The siege: sixes only, one round, more only by spending an Elite.
    const before = g.pol[GONDOR]!;
    const { result } = go(g, attack(g, SH, 'minas_tirith', 'minas_tirith'), { dice: [[5, 5, 5, 5, 5], [1, 1, 1, 1, 1]] });
    expect([result.kind, result.round]).toEqual(['siege', 1]);
    expect(unitsAt(g, FP, at('minas_tirith'))).toBe(5);
    expect(g.pol[GONDOR]).toBe(Math.min(3, before + 1));
    // Every defender falls: the Stronghold is taken.
    go(g, attack(g, SH, 'minas_tirith', 'minas_tirith'), { dice: [[6, 6, 6, 6, 6], [1, 1, 1, 1, 1]] });
    expect([g.siege[at('minas_tirith')], victoryPoints(g, SH)]).toEqual([0, 2]);
    check(g);
  });
  it('can be a sortie, which never leaves the region', () => {
    const g = bare(); war(g, SAURON, GONDOR); put(g, SAURON, 'minas_tirith', 1); put(g, GONDOR, 'minas_tirith', 3); g.siege[at('minas_tirith')] = 1;
    const { result } = go(g, attack(g, FP, 'minas_tirith', 'minas_tirith'), { dice: [[5, 1, 1], [1]] });
    expect([result.kind, g.siege[at('minas_tirith')], unitsAt(g, FP, at('minas_tirith'))]).toEqual(['sortie', 0, 3]);
    check(g);
  });
  it('let Gandalf the White silence the Nazgûl', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'dagorlad', 1, 0, 3); put(g, NORTH, 'noman_lands', 1); g.chr[GANDALF_WHITE] = at('noman_lands');
    const { asked } = go(g, attack(g, SH, 'dagorlad', 'noman_lands'), { dice: [[1], [1, 6]], picks: { white_rider: [true] } });
    expect(asked.filter((q) => q.type === 'dice')).toHaveLength(2);
  });
  it('split off figures that may not fight', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'dagorlad', 1); put(g, 7, 'dagorlad', 1); put(g, NORTH, 'noman_lands', 1);
    const act = choices({ ...g, dice: [[], ['army']] } as Game, SH).flatMap((c) => (c.do === 'die' && c.act.a === 'attack' ? [c.act] : []));
    expect(act).toHaveLength(1);
    expect(stackUnits(act[0]!.army)).toBe(1);
  });
});

describe('the Fellowship', () => {
  it('is found on a 6, one easier for each earlier move', () => {
    const g = newGame(1); g.huntSh = 2;
    go(g, moveFellowship(g), { dice: [[5, 5]] });
    expect([g.progress, g.huntFp, g.corruption]).toEqual([1, 1, 0]);
    go(g, moveFellowship(g), { dice: [[5, 1]], tiles: [tile(1)], picks: { hunt_casualty: ['ring'] } });
    expect([g.progress, g.corruption, g.hidden]).toEqual([2, 1, true]);
  });
  it('gives the Shadow another try for a Stronghold, an army and a Nazgûl nearby', () => {
    const g = bare(); g.region = at('moria'); g.huntSh = 5; put(g, SAURON, 'moria', 1, 0, 1);
    const { asked } = go(g, moveFellowship(g), { dice: [[1, 1, 1, 1, 1], [1, 1, 1]] });
    expect(asked.filter((q) => q.type === 'dice').map((q) => (q as { count: number }).count)).toEqual([5, 3]);
  });
  it('counts successes for an Eye tile, and a Companion can take the blow', () => {
    const g = newGame(1);
    go(g, drawTile(g, 3), { tiles: [tile('eye', true)], blind: [GIMLI], picks: { hunt_casualty: ['random'], revealed_at: [{ to: g.region, strongholds: 0 }] } });
    expect([g.chr[GIMLI], g.corruption, g.hidden]).toEqual([GONE, 1, false]);
  });
  it('lets Merry slip away to soften the blow, then Pippin', () => {
    const g = newGame(1);
    for (const c of [GANDALF, STRIDER, LEGOLAS, GIMLI, BOROMIR]) g.chr[c] = GONE;
    g.guide = MERRY;
    go(g, drawTile(g, 0), { tiles: [tile(3)], picks: { separated_to: [at('rivendell'), at('rivendell')], guide_ability: [true, true, false] } });
    expect([g.chr[MERRY], g.chr[PIPPIN], g.guide, g.corruption]).toEqual([at('rivendell'), at('rivendell'), GOLLUM, 1]);
  });
  it('hides numbered Reveal tiles behind Gollum, who can also give the Ring-bearers away', () => {
    const g = newGame(1);
    for (let c = 0; c <= PIPPIN; c++) g.chr[c] = GONE;
    g.guide = GOLLUM;
    go(g, drawTile(g, 0), { tiles: [tile(1, true)], picks: { guide_ability: [false] } });
    expect([g.hidden, g.corruption]).toEqual([true, 1]);
    go(g, drawTile(g, 0), { tiles: [tile(2)], picks: { guide_ability: [true] } });
    expect([g.hidden, g.corruption]).toEqual([false, 2]);
  });
  it('appears outside the havens when revealed, and pays for passing a Shadow Stronghold', () => {
    const g = bare(); g.progress = 3;
    const moria = journeys(g).find((j) => j.to === at('moria'))!;
    expect(moria.strongholds).toBe(1);
    const h = bare(); h.progress = 3; h.huntSh = 1;
    const r = go(h, moveFellowship(h), { dice: [[6]], tiles: [tile(0, true), tile(2)], picks: { revealed_at: [moria], hunt_casualty: ['ring'] } });
    const q = r.asked.find((x) => x.type === 'pick' && x.why === 'revealed_at') as Pick;
    expect((q.options as { to: number }[]).some((o) => o.to === at('rivendell') || o.to === at('lorien'))).toBe(false);
    expect([h.region, h.progress, h.corruption]).toEqual([at('moria'), 0, 2]);
  });
  it('heals and wakes a nation when declared in a haven', () => {
    const g = newGame(1); g.corruption = 2; g.region = at('lorien');
    declareAt(g, at('edoras'));
    expect([g.corruption, g.act[ROHAN]]).toEqual([1, 1]);
  });
  it('lets the Companions leave, but not through a siege or past a Shadow Stronghold', () => {
    // The rulebook's example (page 39): from Rivendell with the counter on 5, Legolas and Merry reach the Woodland Realm.
    const g = bare(); g.progress = 5;
    expect(problem(g, FP, { a: 'separate', chars: [LEGOLAS, MERRY], to: at('woodland_realm') })).toBeNull();
    g.progress = 0;
    expect(problem(g, FP, { a: 'separate', chars: [LEGOLAS, MERRY], to: at('woodland_realm') })).toMatch(/far/);
    expect(reach(g, at('hollin'), 1)).toContain(at('moria'));
    expect(reach(g, at('moria'), 1).length).toBeGreaterThan(1);
    g.siege[at('rivendell')] = 1;
    expect(reach(g, at('rivendell'), 5)).toEqual([at('rivendell')]);
  });
  it('wins on the fifth step of Mordor, where the Eye counts every Hunt die', () => {
    const g = newGame(1); g.region = at('morannon'); g.huntSh = 3;
    g.tile[tile('eye', true)] = DRAWN;
    enterMordor(g);
    expect(g.tile[tile('eye', true)]).toBe(IN_POOL);
    go(g, moveFellowship(g), { tiles: [tile('eye', true)], picks: { hunt_casualty: ['ring'] } });
    expect([g.mordor, g.corruption, g.hidden]).toEqual([1, 3, false]);
    expect(problem(g, FP, { a: 'walk' })).toMatch(/Hidden/);
    go(g, perform(g, FP, { a: 'hide' }));
    g.mordor = 4;
    go(g, moveFellowship(g), { tiles: [tile(1, true, 'shadow')], picks: { hunt_casualty: ['ring'] } });
    expect([g.mordor, g.winner]).toEqual([4, -1]);
    g.hidden = true;
    go(g, moveFellowship(g), { tiles: [tile(0, true)] });
    expect([g.winner, g.won]).toEqual([FP, 'ring']);
  });
  it('is lost at 12 Corruption, even on the last step', () => {
    const g = newGame(1); g.mordor = 4; g.corruption = 10;
    go(g, moveFellowship(g), { tiles: [tile(3)], picks: { hunt_casualty: ['ring'] } });
    expect([g.winner, g.won]).toEqual([SH, 'corruption']);
  });
  it('suffers for a turn of standing still in Mordor', () => {
    const g = newGame(1); g.mordor = 1;
    run(g, turn(g), (q) => (q.why === 'action' ? (q.options as Choice[]).find((c) => c.do === 'die' && c.act.a === 'skip') : q.options[0]));
    expect(g.corruption).toBe(1);
  });
});

describe('characters', () => {
  it('bring in the Witch-king, who wakes all the Free Peoples', () => {
    const g = newGame(1);
    const act: Act = { a: 'minion', who: WITCH_KING, region: at('barad_dur') };
    expect(problem(g, SH, act)).not.toBeNull();
    war(g, SAURON, ELVES);
    expect(problem(g, SH, act)).toBeNull();
    go(g, perform(g, SH, act));
    expect(NATS[FP].every((n) => g.act[n] === 1)).toBe(true);
    expect(g.minionEver).toBe(true);
  });
  it('bring back Gandalf the White, and crown Aragorn', () => {
    const g = newGame(1);
    expect(problem(g, FP, { a: 'gandalf', region: at('fangorn') })).not.toBeNull();
    g.chr[GANDALF] = GONE; g.minionEver = true;
    expect(problem(g, FP, { a: 'gandalf', region: at('fangorn') })).toBeNull();
    g.chr[STRIDER] = at('minas_tirith');
    go(g, perform(g, FP, { a: 'aragorn' }));
    expect([g.chr[ARAGORN], g.chr[STRIDER], g.act[GONDOR]]).toEqual([at('minas_tirith'), GONE, 1]);
  });
  it('let Gimli rouse the Dwarves with any die, and Saruman raise Isengard', () => {
    const g = newGame(1); g.chr[GIMLI] = at('erebor'); g.act[DWARVES] = 0; g.pol[DWARVES] = 2;
    expect(problem(g, FP, { a: 'envoy', who: GIMLI })).not.toBeNull();
    g.act[DWARVES] = 1;
    go(g, perform(g, FP, { a: 'envoy', who: GIMLI }));
    expect(atWar(g, DWARVES)).toBe(true);
    war(g, ISENGARD); g.chr[SARUMAN] = ORTHANC;
    const before = g.resR[ISENGARD]!;
    go(g, perform(g, SH, { a: 'voice', elites: false }));
    expect(before - g.resR[ISENGARD]!).toBe(3);
    expect(g.chr[BOROMIR]).toBe(IN_FELLOWSHIP);
  });
});
