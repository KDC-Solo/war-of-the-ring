import { describe, expect, it } from 'vitest';
import { FP, ORTHANC, RN, SH, at } from './board';
import { CARDS, addsTile } from './cardlist';
import { changes, describeAct } from './describe';
import { GOLLUM } from './hunt';
import { ARAGORN, GANDALF, GANDALF_WHITE, GONE, LEGOLAS, SARUMAN, STRIDER, WITCH_KING, newGame, type Game } from './state';

/** What the board list says after this change. */
const told = (change: (g: Game) => void, before: (g: Game) => void = () => {}, me: 0 | 1 = FP): string[] => {
  const a = newGame(1), b = newGame(1);
  before(a); before(b); change(b);
  return changes(a, b, me).flatMap((x) => (x.c === 'say' ? [x.text] : []));
};
describe('What to change on the board', () => {
  it('names the figure, the counter and the cards when the Guide is lost', () => {
    const l = told((g) => { g.chr[GANDALF] = GONE; g.guide = STRIDER; });
    expect(l).toEqual([
      'Gandalf the Grey is out of the game: take the figure and the counter out of the Fellowship box, and the card out of the Guide box. The counter and the card go back in the game box. Keep the figure near: Gandalf the White may still come.',
      'Strider is now the Guide: put Strider’s card on top in the Guide box.',
    ]);
  });
  it('says where a Companion who leaves goes', () => {
    expect(told((g) => { g.chr[LEGOLAS] = at('dale'); }).join()).toMatch(/Legolas leaves.*figure to Dale.*counter back in the game box.*in front of you/);
    expect(told((g) => { g.chr[LEGOLAS] = at('dale'); }, undefined, SH).join()).not.toContain('you');
  });
  it('puts a marker under the same figure for Aragorn and Gandalf the White, and never calls them lost', () => {
    const king = told((g) => { g.chr[STRIDER] = GONE; g.chr[ARAGORN] = at('minas_tirith'); }, (g) => { g.chr[STRIDER] = at('minas_tirith'); });
    expect(king.join()).toContain('Aragorn marker under the Strider figure, in Minas Tirith'); expect(king.join()).not.toContain('out of the game');
    const white = told((g) => { g.chr[GANDALF_WHITE] = at('fangorn'); }, (g) => { g.chr[GANDALF] = GONE; });
    expect(white.join()).toContain('Gandalf the White marker under the Gandalf figure, in Fangorn');
  });
  it('brings in Gollum and the Minions by figure and card', () => {
    expect(told((g) => { g.guide = GOLLUM; }).join()).toContain('Gollum card in the Guide box');
    expect(told((g) => { g.chr[SARUMAN] = ORTHANC; }).join()).toContain('Put Saruman’s figure in Orthanc');
  });
  it('says where the defenders of a siege go, and when they come back', () => {
    const r = at('helms_deep'), dark = at('moria');
    expect(told((g) => { g.siege[r] = 1; }).join()).toContain('put the defenders in its Stronghold box');
    expect(told((g) => { g.siege[dark] = 1; }).join()).toContain('in a red Stronghold box');
    expect(told((g) => { g.siege[r] = 0; }, (g) => { g.siege[r] = 1; }).join()).toMatch(/Helm’s Deep is over: move the defenders|Helm's Deep is over: move the defenders/);
  });
  it('reads well backwards too, after an undo', () => {
    expect(told(() => {}, () => {})).toEqual([]);
    const back = (lost: (g: Game) => void) => { const a = newGame(1), b = newGame(1); lost(a); return changes(a, b, FP).flatMap((x) => (x.c === 'say' ? [x.text] : [])).join(' '); };
    expect(back((g) => { g.chr[GANDALF] = GONE; g.guide = STRIDER; })).toMatch(/Gandalf the Grey is back in the Fellowship.*put Gandalf the Grey’s card on top/);
    expect(back((g) => { g.chr[SARUMAN] = ORTHANC; })).toContain('Take Saruman’s figure off the map');
    expect(back((g) => { g.pol[2] = 2; g.act[2] = 1; })).toMatch(/Gondor counter up to the second box.*grey side/);
    expect(back((g) => { g.rings[0] = 2; g.rings[1] = 1; })).toContain('Put the Elven Ring back');
    expect(back((g) => { g.mordor = 2; })).toContain('Move the Ring-bearers to Rivendell');
  });
  it('says where a used Elven Ring goes', () => {
    expect(told((g) => { g.rings[0] = 2; g.rings[1] = 1; }).join()).toMatch(/give it to the Shadow. You have 2 Elven Rings left/);
    expect(told((g) => { g.rings[1] = 0; }, (g) => { g.rings[0] = 2; g.rings[1] = 1; }).join()).toContain('the Shadow used is out of the game');
  });
  it('says when the last figures of a nation have come in', () => {
    const i = 6 * RN + at('mount_gundabad');
    expect(told((g) => { g.reg[i]! += g.resR[6]!; g.resR[6] = 0; }).join()).toMatch(/Sauron: those were the last \d+ Regulars beside the board\. None are left now/);
    expect(told((g) => { g.reg[i]! += 1; g.resR[6]!--; }).join()).not.toContain('the last');
  });
  it('points at the counter on the Political Track', () => {
    expect(told((g) => { g.pol[6] = 3; }).join()).toContain('move the Sauron counter down to At War');
  });
});

describe('cards that add a Hunt tile', () => {
  it('are told apart from all others, and say that nothing moves', () => {
    for (const side of [FP, SH] as const) CARDS[side].forEach((c, k) => {
      expect(addsTile(k), c.name).toBe(c.does.includes('Hunt tile for Mordor'));
      expect(describeAct(side, { a: 'card', card: k }).lines.join().includes('Nothing changes on the board'), c.name).toBe(addsTile(k));
    });
  });
});

it('says why the nations wake when the Witch-king comes', () => {
  const lines = (who: number) => describeAct(SH, { a: 'minion', who, region: ORTHANC }).lines.join(' ');
  expect(lines(WITCH_KING)).toContain('all nations of the Free Peoples become Active');
  expect(lines(SARUMAN)).not.toContain('Active');
});
