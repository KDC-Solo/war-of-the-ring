import { describe, expect, it } from 'vitest';
import { problem, take, usedAs, type Choice } from './actions';
import { run, type Pick } from './ask';
import { combatCards, type Battle } from './battle';
import { DWARVES, EDORAS, ELVES, FP, GONDOR, ISENGARD, MINAS_TIRITH, NATS, NORTH, ORTHANC, ROHAN, SAURON, SH, SOUTHRONS, at, type Side } from './board';
import { CARDS, COMBAT, STAYS, pileOf, type Combat } from './cardlist';
import { cardProblem, playCard } from './cards';
import { GOLLUM, drawTile, moveFellowship } from './hunt';
import {
  ARAGORN, BOROMIR, FOR_MORDOR, GANDALF_WHITE, GIMLI, GONE, IN_POOL, LEGOLAS, MERRY, PIPPIN, REMOVED, SARUMAN, STRIDER, TILES, WITCH_KING,
  activate, armyAt, atWar, barred, clone, newGame, onTable, random, unitsAt, type Game,
} from './state';
import { attack, bare, check, go, i, put, tile, war } from './testkit';
import { play, turn } from './turn';

const id = (side: Side, name: string) => { const k = CARDS[side].findIndex((c) => c.name === name); if (k < 0) throw new Error(name); return k; };
/** A card with this Combat title. */
const fight = (side: Side, name: Combat) => CARDS[side].findIndex((c) => c.combat === name);
const event = (g: Game, side: Side, name: string, given: Parameters<typeof go>[2] = {}) => go(g, playCard(g, side, id(side, name)), given);
const hold = (g: Game, side: Side, ...cards: number[]) => { g.hands[side].push(...cards); for (const p of g.piles[side]) for (const c of cards) if (p.includes(c)) p.splice(p.indexOf(c), 1); };

/** Random play that likes to use its cards. Counts what was played, as events and in battle. */
function wild(seed: number, seen: Set<string>, turns = 25): Game {
  const g = newGame(seed), own = clone(g);
  const any = <T,>(l: readonly T[]) => l[Math.floor(random(own) * l.length)]!;
  run(g, play(g, turns), (q: Pick) => {
    const o = q.options;
    if (q.why === 'action') {
      check(g);
      const cards = (o as Choice[]).filter((c) => c.do === 'die' && (c.act.a === 'card' || c.act.a === 'dispel'));
      const bold = (o as Choice[]).filter((c) => c.do === 'die' && ['attack', 'minion', 'gandalf', 'aragorn', 'walk', 'diplomacy'].includes(c.act.a));
      const c = cards.length && random(own) < 0.5 ? any(cards) : bold.length && random(own) < 0.7 ? any(bold) : any(o as Choice[]);
      if (c.do === 'die' && c.act.a === 'card') seen.add(`${q.side}:${CARDS[q.side][c.act.card]!.name}`);
      return c;
    }
    if (q.why === 'combat_card' && o.length > 1) { const c = any(o.slice(1)) as number; seen.add(`${q.side}:${CARDS[q.side][c]!.combat}`); return c; }
    return any(o);
  });
  check(g);
  return g;
}

describe('the card list', () => {
  it('has 24 cards in each deck, each with an effect, a fighting use and words of our own', () => {
    for (const side of [FP, SH] as const) {
      expect(CARDS[side]).toHaveLength(48);
      expect(new Set(CARDS[side].map((c) => c.name)).size).toBe(48);
      expect(CARDS[side].every((c, k) => (pileOf(k) === 0) === (c.type === 'character'))).toBe(true);
      const g = newGame(1);
      for (let k = 0; k < 48; k++) cardProblem(g, side, k);
    }
    // Counts read off the cards, to catch a slip in the list.
    const count = (side: Side) => CARDS[side].reduce<Record<string, number>>((t, c) => ({ ...t, [c.combat]: (t[c.combat] ?? 0) + 1 }), {});
    expect(count(FP)).toEqual({
      'It is a Gift': 4, 'Blade of Westernesse': 1, 'Mighty Attack': 2, 'Servant of the Secret Fire': 1, 'Andúril': 1, 'Heroic Death': 3, 'Daring Defiance': 3,
      'Fateful Strike': 1, 'Sudden Strike': 3, 'Brave Stand': 3, 'Ents’ Rage': 1, 'Huorn-dark': 1, 'Nameless Wood': 1, 'Daylight': 3, 'No Quarter': 2,
      'Advantageous Position': 4, 'Scouts': 3, 'Shield-wall': 4, 'Confusion': 2, 'Charge': 2, 'Valour': 3,
    });
    expect(count(SH)).toEqual({
      'One for the Dark Lord': 4, 'Cruel as Death': 4, 'They are Terrible': 3, 'Dread and Despair': 3, 'Foul Stench': 3, 'Black Breath': 2, 'Words of Power': 3,
      'Durin’s Bane': 1, 'Devilry of Orthanc': 3, 'Deadly Strife': 3, 'Onslaught': 3, 'Relentless Assault': 3, 'Great Host': 3, 'Mûmakil': 2, 'Swarm of Bats': 2,
      'We Come to Kill': 3, 'Desperate Battle': 3,
    });
  });
});

describe('every card', () => {
  it('keeps the board legal, wherever and however it is played', () => {
    const played = new Set<string>();
    const tryAll = (base: Game, seed: number) => {
      for (const side of [FP, SH] as const) for (let card = 0; card < 48; card++) {
        if (cardProblem(base, side, card)) continue;
        const g = clone(base); g.seed = seed * 100 + card;
        g.table[side] = g.table[side].filter((c) => c !== card);
        for (const p of g.piles[side]) if (p.includes(card)) p.splice(p.indexOf(card), 1);
        g.hands[side] = [card, ...g.hands[side].filter((c) => c !== card).slice(0, 5)];
        run(g, playCard(g, side, card), (q) => q.options[Math.floor(random(g) * q.options.length)]);
        try { check(g); } catch (e) { throw new Error(`${CARDS[side][card]!.name} (game ${seed}): ${(e as Error).message}`); }
        played.add(`${side}:${CARDS[side][card]!.name}`);
      }
    };
    // Positions from random games, then every card that is allowed there, with random answers.
    for (let seed = 1; seed <= 24; seed++) {
      const base = wild(seed, new Set(), 2 + (seed % 9));
      if (base.winner >= 0) continue;
      if (seed % 3 === 0) { base.chr[GANDALF_WHITE] = at('fangorn'); base.chr[0] = GONE; base.hidden = false; }
      if (seed % 3 === 1) { base.chr[STRIDER] = GONE; base.chr[ARAGORN] = EDORAS; base.chr[SARUMAN] = ORTHANC; }
      if (seed % 3 === 1 && base.ctrl[ORTHANC] !== SH) base.chr[SARUMAN] = GONE;
      if (seed % 2) { war(base, ...NATS[SH], ROHAN, ELVES); base.act[GONDOR] = 1; }
      tryAll(base, seed);
    }
    // A late war for the rarer cards: Minas Tirith besieged, help near, Lórien lost, Aragorn abroad.
    for (let seed = 200; seed < 230; seed++) {
      const g = bare(); war(g, SAURON, SOUTHRONS, GONDOR, ELVES);
      put(g, SAURON, 'minas_tirith', 5, 1, 3); put(g, GONDOR, 'minas_tirith', 3, 1, 1); g.siege[MINAS_TIRITH] = 1; g.chr[WITCH_KING] = MINAS_TIRITH;
      put(g, GONDOR, 'lossarnach', 3, 1, 1); g.chr[BOROMIR] = at('lossarnach');
      put(g, SAURON, 'lorien', 2); g.ctrl[at('lorien')] = SH; put(g, ELVES, 'rivendell', 2, 3, 1);
      put(g, GONDOR, 'osgiliath', 2); g.chr[STRIDER] = GONE; g.chr[ARAGORN] = at('osgiliath');
      check(g);
      tryAll(g, seed);
    }
    const missing = [FP, SH].flatMap((s) => CARDS[s as Side].map((c) => `${s}:${c.name}`)).filter((n) => !played.has(n));
    expect(missing).toEqual([]);
  }, 60000);
  it('turns up in whole games played at random, in battle too', () => {
    const seen = new Set<string>();
    for (let seed = 100; seed < 118; seed++) wild(seed, seen);
    const battles = [...seen].filter((s) => s.split(':')[1]! in COMBAT);
    expect(battles.length).toBeGreaterThan(22);
    expect(seen.size - battles.length).toBeGreaterThan(70);
  }, 60000);
});

describe('dice for cards', () => {
  it('an Event die plays any card, other dice only their own kind', () => {
    const g = newGame(1);
    const athelas = { a: 'card', card: id(FP, 'Athelas') } as const, mazarbul = { a: 'card', card: id(FP, 'Book of Mazarbul') } as const, rangers = { a: 'card', card: id(FP, 'Faramir’s Rangers') } as const;
    expect([usedAs(g, FP, 'event', athelas), usedAs(g, FP, 'character', athelas), usedAs(g, FP, 'muster', athelas)]).toEqual(['event', 'character', null]);
    expect([usedAs(g, FP, 'muster_army', mazarbul), usedAs(g, FP, 'muster_army', rangers), usedAs(g, FP, 'character', rangers)]).toEqual(['muster', 'army', null]);
    expect(usedAs(g, FP, 'will', rangers)).toBe('event');
  });
  it('Gandalf as Guide and the Palantír draw a card after an Event die', () => {
    const g = newGame(1); const c = id(FP, 'Bilbo’s Song'); hold(g, FP, c); g.dice = [['event', 'character'], []];
    go(g, take(g, FP, { do: 'die', die: 'event', act: { a: 'card', card: c } }));
    expect(g.hands[FP]).toHaveLength(1);
    expect(pileOf(g.hands[FP][0]!)).toBe(0);
    const p = id(SH, 'The Palantír of Orthanc'), m = id(SH, 'Morgul Wound');
    g.chr[SARUMAN] = ORTHANC; g.hidden = false; hold(g, SH, p, m); g.dice = [[], ['event', 'event', 'character']];
    go(g, take(g, SH, { do: 'die', die: 'event', act: { a: 'card', card: p } }));
    expect([g.table[SH], g.hands[SH]]).toEqual([[p], [m]]);
    go(g, take(g, SH, { do: 'die', die: 'event', act: { a: 'card', card: m } }), { picks: { draw_from: [1] } });
    expect(g.hands[SH].map(pileOf)).toEqual([1]);
    // The Free Peoples can remove it with an Elven Ring.
    const act = { a: 'dispel', card: p, ring: true } as const;
    g.dice[FP] = ['muster'];
    expect([problem(g, FP, act), usedAs(g, FP, 'muster', act), usedAs(g, FP, 'muster', { a: 'dispel', card: p })]).toEqual([null, 'any', null]);
    go(g, take(g, FP, { do: 'die', die: 'muster', act }));
    expect([g.table[SH], g.rings]).toEqual([[], [2, 1]]);
  });
});

describe('rulings from the official FAQ', () => {
  it('draw every card before discarding', () => {
    const g = newGame(1); hold(g, FP, 0, 1, 2, 3, 4, 5); g.chr[BOROMIR] = MINAS_TIRITH;
    const { asked } = event(g, FP, 'House of the Stewards');
    const q = asked.filter((x): x is Pick => x.type === 'pick' && x.why === 'discard');
    expect(q.map((x) => x.options.length)).toEqual([8, 7]);
    expect(g.hands[FP]).toHaveLength(6);
  });
  it('count a settlement as the Free Peoples’ even when the Shadow holds it', () => {
    const g = newGame(1); g.region = EDORAS; g.ctrl[EDORAS] = SH;
    expect(cardProblem(g, SH, id(SH, 'Orc Patrol'))).not.toBeNull();
  });
  it('allow Devilry of Orthanc only in a siege, on either side of the wall', () => {
    const g = bare(), hd = at('helms_deep'), card = fight(SH, 'Devilry of Orthanc'); put(g, ISENGARD, 'fords_of_isen', 2); put(g, ROHAN, 'helms_deep', 2); hold(g, SH, card);
    const b = (kind: Battle['kind'], attacker: Side, from: number, to: number, army = armyAt(g, attacker, from)): Battle => ({ kind, attacker, from, to, army, round: 1, terms: {} });
    expect(combatCards(g, b('field', SH, at('fords_of_isen'), hd), SH, false)).toEqual([]);
    put(g, ISENGARD, 'helms_deep', 2); g.siege[hd] = 1;
    expect(combatCards(g, b('siege', SH, hd, hd), SH, false)).toEqual([card]);
    expect(combatCards(g, b('sortie', FP, hd, hd), SH, false)).toEqual([]);
    put(g, ISENGARD, 'orthanc', 1); put(g, ROHAN, 'orthanc', 3); g.siege[ORTHANC] = 1;
    expect(combatCards(g, b('siege', FP, ORTHANC, ORTHANC), SH, false)).toEqual([card]);
  });
});

describe('cards on the table', () => {
  it('soften, swap or prevent a Hunt tile', () => {
    const g = newGame(1), axe = id(FP, 'Axe and Bow'), coat = id(FP, 'Mithril Coat and Sting'), staff = id(FP, 'Wizard’s Staff');
    g.table[FP] = [axe, coat];
    go(g, drawTile(g, 0), { tiles: [tile(3)], picks: { hunt_card: [axe], hunt_casualty: ['ring'] } });
    expect([g.corruption, g.table[FP]]).toEqual([2, [coat]]);
    const three = tile(3); g.tile[three] = IN_POOL;
    go(g, drawTile(g, 0), { tiles: [three, tile(0, true)], picks: { hunt_card: [coat] } });
    expect([g.corruption, g.hidden, g.table[FP], g.tile[three]]).toEqual([2, false, [], IN_POOL]);
    g.table[FP] = [staff];
    const { asked } = go(g, drawTile(g, 0));
    expect([asked.length, g.table[FP]]).toEqual([1, []]);
  });
  it('are lost with the Companion they need', () => {
    const g = newGame(1), horn = id(FP, 'Horn of Gondor');
    g.table[FP] = [horn]; g.chr[BOROMIR] = GONE;
    expect(onTable(g, FP, horn)).toBe(false);
  });
  it('let the Balrog strike in Moria, before the Stronghold does', () => {
    const g = bare(); g.region = at('hollin'); g.progress = 1; g.huntSh = 1; g.table[SH] = [id(SH, 'Balrog of Moria')];
    const r = go(g, moveFellowship(g), {
      dice: [[6]], tiles: [tile(0, true), tile(2), tile(1)],
      picks: { revealed_at: [{ to: at('moria'), strongholds: 1, moria: true }], hunt_casualty: ['ring', 'ring'] },
    });
    expect(r.asked.filter((q) => q.type === 'blind')).toHaveLength(3);
    expect([g.corruption, g.table[SH]]).toEqual([3, []]);
  });
  it('protect the Elven refuges until the Shadow pays', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'high_pass', 3); hold(g, FP, id(FP, 'A Power too Great'));
    event(g, FP, 'A Power too Great');
    expect(g.pol[ELVES]).toBe(1);
    expect(barred(g, at('rivendell'))).toBe(true);
    const move = { a: 'march', moves: [{ from: at('fords_of_bruinen'), to: at('rivendell'), army: armyAt(g, SH, at('high_pass')) }] } as const;
    expect(problem(g, SH, { ...move, moves: [...move.moves] })).not.toBeNull();
    const act = { a: 'dispel', card: id(FP, 'A Power too Great') } as const;
    expect(problem(g, SH, act)).toMatch(/costs/);
    hold(g, SH, id(SH, 'Orc Patrol'), id(SH, 'Olog-hai')); g.dice[SH] = ['muster'];
    go(g, take(g, SH, { do: 'die', die: 'muster', act }));
    expect([g.hands[SH], g.table[FP]]).toEqual([[], []]);
  });
  it('Wormtongue keeps Rohan asleep, except for the right visitor', () => {
    const g = newGame(1), w = id(SH, 'Wormtongue'); g.chr[SARUMAN] = ORTHANC; g.table[SH] = [w];
    activate(g, ROHAN, 'entered', at('westemnet'));
    expect(g.act[ROHAN]).toBe(0);
    activate(g, ROHAN, 'attacked', EDORAS);
    expect([g.act[ROHAN], g.table[SH]]).toEqual([1, []]);
  });
  it('Threats and Promises stops Muster dice on passive nations until an attack', () => {
    const g = bare(); war(g, SAURON); g.table[SH] = [id(SH, 'Threats and Promises')];
    expect(problem(g, FP, { a: 'diplomacy', nation: ROHAN })).toMatch(/Threats/);
    expect(problem(g, FP, { a: 'diplomacy', nation: ELVES })).toBeNull();
    put(g, SAURON, 'dagorlad', 1); put(g, NORTH, 'noman_lands', 1);
    go(g, attack(g, SH, 'dagorlad', 'noman_lands'), { dice: [[1], [1]], picks: { press_on: [false] } });
    expect(g.table[SH]).toEqual([]);
  });
  it('The Last Battle keeps Fellowship dice out of the Hunt Box', () => {
    const g = bare(); g.chr[STRIDER] = GONE; g.chr[ARAGORN] = at('dagorlad'); put(g, GONDOR, 'dagorlad', 2);
    g.table[FP] = [id(FP, 'The Last Battle')];
    go(g, moveFellowship(g));
    expect(g.huntFp).toBe(0);
  });
});

describe('events', () => {
  it('special tiles wait for Mordor', () => {
    const g = newGame(1); event(g, SH, 'Shelob’s Lair'); event(g, FP, 'Elven Rope'); event(g, FP, 'Elven Cloaks');
    expect([...g.tile].filter((x) => x === FOR_MORDOR)).toHaveLength(3);
    g.mordor = 0; event(g, FP, 'Phial of Galadriel');
    expect(g.tile[tile(-2, false, 'fellowship')]).toBe(IN_POOL);
  });
  it('Isildur’s Bane cannot be softened; Orc Patrol throws Eyes away', () => {
    const g = newGame(1); g.region = at('hollin'); g.table[FP] = [id(FP, 'Axe and Bow')];
    event(g, SH, 'Isildur’s Bane', { tiles: [tile(3)] });
    expect(g.corruption).toBe(3);
    event(g, SH, 'Orc Patrol', { tiles: [tile('eye', true)] });
    expect([g.corruption, g.hidden]).toEqual([3, true]);
    g.region = at('rivendell');
    expect(cardProblem(g, SH, id(SH, 'Orc Patrol'))).not.toBeNull();
  });
  it('Challenge of the King removes Eyes for good, or costs his life', () => {
    const g = newGame(1), eyes = TILES.flatMap((t, k) => (t.kind === 'standard' && t.value === 'eye' ? [k] : [])); g.chr[STRIDER] = MINAS_TIRITH;
    event(g, FP, 'Challenge of the King', { tiles: [eyes[0]!, eyes[1]!, tile(3)] });
    expect([g.tile[eyes[0]!], g.tile[eyes[1]!], g.tile[tile(3)], g.chr[STRIDER]]).toEqual([REMOVED, REMOVED, IN_POOL, MINAS_TIRITH]);
    const h = newGame(1); h.chr[STRIDER] = MINAS_TIRITH;
    event(h, FP, 'Challenge of the King', { tiles: eyes.slice(0, 3) });
    expect([h.chr[STRIDER], h.tile[eyes[0]!]]).toEqual([GONE, IN_POOL]);
  });
  it('the Ents break Orthanc, Saruman and all', () => {
    const g = bare(); g.chr[GANDALF_WHITE] = at('fangorn'); g.chr[SARUMAN] = ORTHANC; put(g, ISENGARD, 'orthanc', 2, 0, 0); put(g, SAURON, 'orthanc', 0, 0, 1);
    event(g, FP, 'The Ents Awake: Huorns', { dice: [[4, 5, 1]] });
    expect([unitsAt(g, SH, ORTHANC), g.chr[SARUMAN], g.ldr[i(SAURON, 'orthanc')]]).toEqual([0, GONE, 0]);
    expect(atWar(g, ISENGARD)).toBe(true);
  });
  it('the Dead Men clear Pelargir and give it back to Gondor', () => {
    const g = bare(); g.chr[STRIDER] = EDORAS; put(g, SOUTHRONS, 'pelargir', 4); g.ctrl[at('pelargir')] = SH;
    event(g, FP, 'Dead Men of Dunharrow', { dice: [[2]], picks: { card_region: [at('pelargir')], retreat: [at('west_harondor')] } });
    expect([unitsAt(g, SH, at('west_harondor')), g.reg[i(GONDOR, 'pelargir')], g.ctrl[at('pelargir')], g.chr[STRIDER]]).toEqual([2, 3, FP, at('pelargir')]);
    check(g);
  });
  it('Grond pounds the gate for three rounds and silences the walls at first', () => {
    const g = bare(); war(g, SAURON); put(g, SAURON, 'minas_tirith', 5); put(g, GONDOR, 'minas_tirith', 5); g.siege[MINAS_TIRITH] = 1; g.chr[WITCH_KING] = MINAS_TIRITH;
    hold(g, FP, fight(FP, 'Shield-wall'));
    const miss = [1, 1, 1, 1, 1], two = [1, 1];
    const { asked } = event(g, SH, 'Grond, Hammer of the Underworld', { dice: [miss, miss, two, miss, miss, two, miss, miss, two] });
    const chances = asked.filter((q) => q.type === 'pick' && q.why === 'combat_card' && q.side === FP);
    expect(asked.filter((q) => q.type === 'dice' && q.why === 'battle')).toHaveLength(6);
    expect(chances).toHaveLength(2);
  });
  it('the Corsairs land and fight to the end', () => {
    const g = bare(); war(g, SOUTHRONS); put(g, SOUTHRONS, 'umbar', 5); put(g, GONDOR, 'pelargir', 1);
    expect(problem(g, SH, { a: 'card', card: id(SH, 'Corsairs of Umbar') })).toMatch(/hand/);
    const { asked } = event(g, SH, 'Corsairs of Umbar', {
      picks: { card_army: [{ from: at('umbar'), to: at('pelargir'), army: armyAt(g, SH, at('umbar')) }], retreat: [-1] }, dice: [[5, 5, 5, 5, 5], [1], [5, 1, 1, 1, 1], [1]],
    });
    expect(asked.some((q) => q.type === 'pick' && q.why === 'press_on')).toBe(false);
    expect([unitsAt(g, SH, at('pelargir')), g.ctrl[at('pelargir')], unitsAt(g, SH, at('umbar'))]).toEqual([5, SH, 0]);
  });
  it('Lure of the Ring, Candles and Morgul Wound add Corruption', () => {
    const g = newGame(1); g.hidden = false; g.region = at('hollin');
    event(g, SH, 'Lure of the Ring', { blind: [LEGOLAS], picks: { card_option: [false] } });
    expect(g.corruption).toBe(2);
    event(g, SH, 'Morgul Wound'); event(g, SH, 'Morgul Wound');
    expect(g.corruption).toBe(5);
    event(g, SH, 'Candles of Corpses', { dice: [[4, 6, 3]] });
    expect(g.corruption).toBe(7);
    g.guide = GOLLUM; event(g, SH, 'Candles of Corpses', { dice: [[4, 6, 3]] }); event(g, FP, 'Bilbo’s Song');
    expect(g.corruption).toBe(6);
  });
  it('Companions rouse the Dwarves with the Book of Mazarbul', () => {
    const g = newGame(1); g.chr[GIMLI] = at('dale');
    event(g, FP, 'Book of Mazarbul', { picks: { card_companions: [{ chars: [GIMLI], to: at('erebor') }, null] } });
    expect([atWar(g, DWARVES), g.act[DWARVES]]).toEqual([true, 1]);
  });
  it('armies march far to join others, but only through open country', () => {
    const set = () => { const g = bare(); war(g, SAURON); put(g, SAURON, 'morannon', 3); put(g, SAURON, 'noman_lands', 1); return g; };
    const north = (g: Game) => run(g, playCard(g, SH, id(SH, 'Shadows Gather')), (q) => (q.options as { from: number }[]).find((t) => t.from === at('morannon')));
    const g = set();
    north(g);
    expect([unitsAt(g, SH, at('morannon')), unitsAt(g, SH, at('noman_lands'))]).toEqual([0, 4]);
    // An enemy army on the only short road stops them.
    const h = set(); for (const r of ['dagorlad', 'ash_mountains', 'eastern_emyn_muil', 'dead_marshes']) put(h, GONDOR, r, 1);
    expect(cardProblem(h, SH, id(SH, 'Shadows Gather'))).toBeNull();
    event(h, SH, 'Shadows Gather');
    expect(unitsAt(h, SH, at('noman_lands'))).toBe(1);
  });
});

describe('choosing exactly who goes', () => {
  /** Answer the card's question with a choice that is not on its list. */
  const choose = (g: Game, name: string, answer: unknown) => go(g, playCard(g, FP, id(FP, name)), { picks: { card_army: [answer], card_companions: [answer] } });
  const some = (n: number, reg: number, eli = 0, ldr = 0, chars: number[] = []) => { const s = armyAt(bare(), FP, 0); s.reg[n] = reg; s.eli[n] = eli; s.ldr[n] = ldr; s.chars = chars; return s; };
  it('any part of an army may march through a day and a night, but not every part', () => {
    const set = () => { const g = bare(); war(g, GONDOR); put(g, GONDOR, 'minas_tirith', 4, 2, 1); g.chr[BOROMIR] = MINAS_TIRITH; return g; };
    const g = set(), path = [at('lossarnach'), at('pelargir')];
    choose(g, 'Through a Day and a Night', { from: MINAS_TIRITH, army: some(GONDOR, 1, 2, 0, [BOROMIR]), path });
    expect([g.reg[i(GONDOR, 'pelargir')], g.eli[i(GONDOR, 'pelargir')], g.chr[BOROMIR], unitsAt(g, FP, MINAS_TIRITH)]).toEqual([1, 2, at('pelargir'), 3]);
    check(g);
    expect(() => choose(set(), 'Through a Day and a Night', { from: MINAS_TIRITH, army: some(GONDOR, 1), path })).toThrow(/Companion/);
    expect(() => choose(set(), 'Through a Day and a Night', { from: MINAS_TIRITH, army: some(GONDOR, 9, 0, 0, [BOROMIR]), path })).toThrow(/not there/);
    expect(() => choose(set(), 'Through a Day and a Night', { from: MINAS_TIRITH, army: some(GONDOR, 4, 2, 0, [BOROMIR]), path })).toThrow(/Leaders/);
    expect(() => choose(set(), 'Through a Day and a Night', { from: MINAS_TIRITH, army: some(GONDOR, 1, 0, 0, [BOROMIR]), path: [at('dol_amroth')] })).toThrow(/way/);
  });
  it('three or more Companions may travel together', () => {
    const g = newGame(1); g.progress = 1;
    choose(g, 'I Will Go Alone', { chars: [LEGOLAS, GIMLI, MERRY], to: at('fords_of_bruinen') });
    expect([LEGOLAS, GIMLI, MERRY].map((c) => g.chr[c])).toEqual(Array(3).fill(at('fords_of_bruinen')));
    const far = newGame(1);
    expect(() => choose(far, 'I Will Go Alone', { chars: [LEGOLAS, GIMLI, MERRY], to: MINAS_TIRITH })).toThrow(/cannot get there/);
  });
  it('the Woses guide as many as you like to Minas Tirith', () => {
    const g = bare(); war(g, ROHAN); put(g, ROHAN, 'edoras', 3, 2, 1);
    choose(g, 'Paths of the Woses', { from: EDORAS, to: MINAS_TIRITH, army: some(ROHAN, 0, 2, 1) });
    expect([g.eli[i(ROHAN, 'minas_tirith')], g.ldr[i(ROHAN, 'minas_tirith')], g.reg[i(ROHAN, 'edoras')]]).toEqual([2, 1, 3]);
    check(g);
  });
  it('after a victory any part of the army may move in', () => {
    const set = () => { const g = bare(); war(g, NORTH); put(g, NORTH, 'dale', 3, 1, 1); put(g, SAURON, 'vale_of_the_carnen', 1); return g; };
    const fightIt = (g: Game, going: unknown) => go(g, attack(g, FP, 'dale', 'vale_of_the_carnen'), { dice: [[6, 6, 6, 6], [1]], picks: { advance: [going] } });
    const g = set(); fightIt(g, some(NORTH, 2, 0, 1));
    expect([g.reg[i(NORTH, 'vale_of_the_carnen')], g.ldr[i(NORTH, 'vale_of_the_carnen')], unitsAt(g, FP, at('dale'))]).toEqual([2, 1, 2]);
    expect(() => fightIt(set(), some(NORTH, 3, 1, 0))).toThrow(/Leaders/);
  });
});

describe('Combat cards', () => {
  const field = (sh: [number, number, number], fp: [number, number, number]) => {
    const g = bare(); war(g, SAURON, NORTH); put(g, SAURON, 'dagorlad', ...sh); put(g, NORTH, 'noman_lands', ...fp); return g;
  };
  const fightOn = (g: Game, dark: Combat | null, free: Combat | null, dice: number[][], picks: Partial<Record<Pick['why'], unknown[]>> = {}) => {
    const d = dark ? fight(SH, dark) : -1, f = free ? fight(FP, free) : -1;
    if (d >= 0) hold(g, SH, d); if (f >= 0) hold(g, FP, f);
    const n = [...(d >= 0 ? [d] : []), ...(f >= 0 ? [f] : [])];
    return go(g, attack(g, SH, 'dagorlad', 'noman_lands'), { dice, picks: { press_on: [false], ...picks, combat_card: n } });
  };
  const left = (g: Game) => [unitsAt(g, SH, at('dagorlad')) + unitsAt(g, SH, at('noman_lands')), unitsAt(g, FP, at('noman_lands'))];

  it('change dice: Desperate Battle helps both, Daylight limits the Shadow', () => {
    const g = field([5, 0, 0], [5, 0, 0]);
    fightOn(g, 'Desperate Battle', null, [[4, 4, 1, 3, 3], [4, 1, 1, 1, 1]]);
    expect(left(g)).toEqual([4, 3]);
    const h = field([5, 0, 0], [5, 0, 0]);
    fightOn(h, null, 'Daylight', [[5, 1, 1], [1, 1, 1, 1, 1]]);
    expect(left(h)).toEqual([5, 4]);
  });
  it('a 1 always misses and a 6 always hits', () => {
    const g = field([1, 0, 0], [2, 0, 0]);
    fightOn(g, 'Deadly Strife', null, [[1], [2, 1]]);
    expect(left(g)).toEqual([1, 2]);
  });
  it('cancel each other: Swarm of Bats beats Shield-wall, Daring Defiance beats Deadly Strife', () => {
    const g = field([5, 0, 0], [5, 0, 0]);
    fightOn(g, 'Swarm of Bats', 'Shield-wall', [[5, 5, 1, 1, 1], [1, 1, 1, 1, 1]]);
    expect(left(g)).toEqual([5, 3]);
    const h = field([5, 0, 0], [4, 0, 0]); h.chr[LEGOLAS] = at('noman_lands');
    // Legolas still adds a die, but his Leadership is spent.
    fightOn(h, 'Deadly Strife', 'Daring Defiance', [[4, 4, 4, 4, 4], [4, 4, 4, 4, 4]]);
    expect(left(h)).toEqual([5, 4]);
  });
  it('attack first: Charge, Sudden Strike and Durin’s Bane', () => {
    const g = field([1, 0, 0], [0, 2, 0]);
    const { asked } = fightOn(g, null, 'Charge', [[5, 1]]);
    expect(asked.some((q) => q.type === 'dice' && q.why === 'battle')).toBe(false);
    expect(left(g)[0]).toBe(0);
    const h = field([2, 0, 0], [2, 0, 1]);
    fightOn(h, null, 'Sudden Strike', [[5], [1], [1, 1], [1]]);
    expect(left(h)).toEqual([1, 2]);
  });
  it('Scouts slip away before the dice', () => {
    const g = field([3, 0, 0], [2, 0, 0]);
    const { asked } = fightOn(g, null, 'Scouts', [], { retreat: [at('southern_rhovanion')] });
    expect(asked.some((q) => q.type === 'dice')).toBe(false);
    expect([unitsAt(g, FP, at('southern_rhovanion')), unitsAt(g, SH, at('noman_lands'))]).toEqual([2, 3]);
    check(g);
  });
  it('Confusion turns 1s on the Shadow, and they cannot be rolled again', () => {
    const g = field([3, 0, 5], [3, 0, 0]);
    fightOn(g, null, 'Confusion', [[1, 1, 2], [1, 1, 1], [2]]);
    expect(left(g)).toEqual([1, 3]);
  });
  it('Relentless Assault and Onslaught pay in blood', () => {
    const g = field([4, 0, 0], [5, 0, 0]);
    fightOn(g, 'Relentless Assault', null, [[3, 3], [1, 1, 1, 1, 1]], { sacrifice: [2] });
    expect(left(g)).toEqual([2, 3]);
    const h = field([4, 0, 0], [5, 0, 0]);
    fightOn(h, 'Onslaught', null, [[1, 1, 1, 1], [1, 1, 1, 1, 1], [4, 4, 1]], { sacrifice: [3] });
    expect(left(h)).toEqual([1, 3]);
    check(h);
  });
  it('Black Breath and Fateful Strike slay heroes after a re-roll hit', () => {
    const g = field([2, 0, 1], [3, 0, 0]); g.chr[MERRY] = at('noman_lands');
    fightOn(g, 'Black Breath', null, [[1, 1], [1, 1, 1], [5], [1]], { slay: [{ character: MERRY }] });
    expect([g.chr[MERRY], left(g)]).toEqual([GONE, [2, 2]]);
    const h = field([3, 0, 1], [2, 0, 1]); h.chr[WITCH_KING] = at('dagorlad'); h.chr[PIPPIN] = at('noman_lands');
    fightOn(h, null, 'Fateful Strike', [[1, 1, 1], [1, 1], [1, 1, 1], [5, 5]], { slay: [{ character: WITCH_KING }] });
    expect(h.chr[WITCH_KING]).toBe(GONE);
  });
  it('Heroic Death and Shield-wall turn hits aside; Dread and Despair takes dice', () => {
    const g = field([3, 0, 0], [3, 0, 1]);
    fightOn(g, null, 'Heroic Death', [[5, 5, 1], [1, 1, 1], [1]], { heroic_death: [{ leader: NORTH }] });
    expect([left(g), g.deadL[NORTH]]).toEqual([[3, 2], 1]);
    const h = field([3, 0, 2], [3, 0, 0]);
    fightOn(h, 'Dread and Despair', null, [[1, 1, 1], [1]], { forfeit: [2] });
    expect(left(h)).toEqual([3, 3]);
  });
  it('Andúril and Mighty Attack turn misses into hits', () => {
    const g = field([5, 0, 0], [2, 0, 0]); g.chr[STRIDER] = GONE; g.chr[ARAGORN] = at('noman_lands');
    fightOn(g, null, 'Andúril', [[1, 1, 1, 1, 1], [1, 1, 1]]);
    expect(left(g)).toEqual([3, 2]);
  });
  it('need the right people and places', () => {
    const g = field([3, 0, 0], [3, 0, 0]);
    g.hands[FP] = Array.from({ length: 48 }, (_, k) => k); g.hands[SH] = g.hands[FP].slice();
    const b: Battle = { attacker: SH, from: at('dagorlad'), to: at('noman_lands'), army: armyAt(g, SH, at('dagorlad')), kind: 'field', round: 1, terms: {} };
    const names = (s: Side) => [...new Set(combatCards(g, b, s, false).map((c) => CARDS[s][c]!.combat))].sort();
    expect(names(FP)).toEqual(['Confusion', 'Daylight', 'No Quarter', 'Scouts', 'Shield-wall']);
    expect(names(SH)).toEqual(['Deadly Strife', 'Desperate Battle', 'Great Host', 'Onslaught', 'Relentless Assault', 'Swarm of Bats']);
  });
});

it('a whole turn with cards ends properly', () => {
  const g = newGame(3); run(g, turn(g), (q) => q.options[0]);
  expect(g.hands.map((h) => h.length).every((n) => n <= 6)).toBe(true);
  expect(STAYS[0].length + STAYS[1].length).toBe(14);
});
