// What a siege means right now for the person: who is where, which dice, and what each side can do.

import { FP, HOME, RN, VP, other, regionName, type Side } from './board';
import { able, attacks } from './army';
import { nationName, stackText } from './describe';
import { armyAt, atWar, besieged, isLed, leadership, stackUnits, strength, type Game, type Stack } from './state';

export interface SiegeFacts { region: number; /** You are the one inside. */ shutIn: boolean; short: string; facts: [string, string][] }

const dice = (g: Game, s: Stack): string => {
  const n = Math.min(5, strength(s)), again = Math.min(n, leadership(g, s));
  return `${n} ${n === 1 ? 'die' : 'dice'}${again ? `, with ${again === 1 ? 'one re-roll' : `up to ${again} re-rolls`}` : ''}`;
};

export function siegeFacts(g: Game, me: Side, region: number): SiegeFacts {
  const shutIn = besieged(g, me, region), name = regionName(region);
  const mine = armyAt(g, me, region), foe = armyAt(g, other(me), region), They = me === FP ? 'The Shadow' : 'The Free Peoples';
  const ready: Stack = { ...able(mine, (n) => atWar(g, n)), chars: mine.chars }, fights = attacks(g, me).some((a) => a.from === region && a.to === region), led = fights && isLed(g, ready);
  const leader = me === FP ? 'a Leader or Companion' : 'a Nazgûl or Minion', worth = VP[region] ? ` It is worth ${VP[region]} victory points.` : '';
  const atPeace = mine.reg.flatMap((r, n) => (r + mine.eli[n]! > 0 && !atWar(g, n) ? [nationName(n)] : []));
  const how = (then: string) => (!fights ? (atPeace.length ? `Your troops there cannot attack until their nation is At War (${atPeace.join(', ')}).` : 'Your troops there cannot attack now.')
    : `Spend an Army die${led ? ' or a Character die' : ''}: choose Attack, tap ${name}, then “${then}”.${led ? '' : ` A Character die needs ${leader} there.`}`);
  const units = stackUnits(mine), elites = ready.eli.reduce((a, b) => a + b, 0);
  const facts: [string, string][] = shutIn ? [
    ['Inside', `You: ${stackText(mine)}. Five units fit at most.`],
    ['Around it', `${They}: ${stackText(foe)}.`],
    ['If they attack', `They hit only on a 6. You hit on a 5 or 6, and roll ${dice(g, mine)}. It lasts one round. Each extra round turns one of their Elites into a Regular.`],
    ['Attack out', `${how('Attack the army outside the walls')}${fights ? ' Then both sides hit on a 5 or 6. When you stop, you go back inside.' : ''}`],
    ['Help', 'Your army next door can attack the army around the Stronghold. Those inside do not join that battle.'],
    ['Until it ends', 'The army inside cannot retreat, and a Muster die cannot bring troops in there.'],
    ['You lose it', `When no unit is left inside.${HOME[region] === me ? worth : ''}`],
  ] : [
    ['Around it', `You: ${stackText(mine)}.`],
    ['Inside', `${They}: ${stackText(foe)}.`],
    ['Attack', how('Storm the Stronghold')],
    ['Dice', `You hit only on a 6${fights ? `, and roll ${dice(g, ready)}` : ''}. They hit on a 5 or 6, and roll ${dice(g, foe)}.`],
    ['Rounds', `One round for each attack. ${elites ? `To fight on at once, turn an Elite into a Regular. You have ${elites} ${elites === 1 ? 'Elite' : 'Elites'} there.` : 'You have no Elite there to pay for another round.'}`],
    ['Keep going', 'Units left on both sides? The siege goes on. Attack again with another die, this turn or later.'],
    ['More troops', units >= 10 ? 'You have 10 units there. No more fit.' : `Move an army in from next door, like any move. You have ${units} of 10 units there.`],
    ['You win it', `When no unit is left inside and you still have one.${HOME[region] !== me ? worth : ''}`],
    ['It ends', 'If all your units leave.'],
  ];
  return { region, shutIn, short: shutIn ? `Your ${units} against ${stackUnits(foe)} outside` : `Your ${units} around their ${stackUnits(foe)}`, facts };
}

export const sieges = (g: Game, me: Side): SiegeFacts[] => Array.from({ length: RN }, (_, r) => r).filter((r) => g.siege[r]).map((r) => siegeFacts(g, me, r));
