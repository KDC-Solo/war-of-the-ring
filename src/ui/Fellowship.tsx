// The Fellowship at a glance, always in view; a tap opens everything there is to know about it.

import { useState } from 'react';
import { DIST, FP, MINAS_MORGUL, MORANNON, regionName, type Side } from '../engine/game/board';
import { who } from '../engine/game/describe';
import { nextHunt } from '../engine/game/hunt';
import { ARAGORN, CHARACTERS, GANDALF, GANDALF_WHITE, GONE, STRIDER, WAITING, companions, type Game } from '../engine/game/state';
import { Sheet } from './Sheet';

const count = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
const short = (i: number) => who(i).replace(' the Grey', '');

/** Companions no longer with the Ring: on the map, or lost. Gandalf and Strider may have come back as someone greater. */
const gone = (g: Game, i: number): boolean => CHARACTERS[i]!.side === FP && (g.chr[i]! >= 0 || (g.chr[i] === GONE && !(i === GANDALF && g.chr[GANDALF_WHITE] !== WAITING) && !(i === STRIDER && g.chr[ARAGORN] !== WAITING)));

/** The Fellowship Track as it should look on the board, both counters in place. */
const Track = ({ g }: { g: Game }) => {
  const at = g.mordor >= 0 ? -1 : g.progress, state = g.hidden ? 'Hidden' : 'Revealed';
  return (
    <span className="ftrack" role="img" aria-label={`Fellowship Track: ${at >= 0 ? `Progress counter on ${at}, ${state} side up. ` : ''}Corruption counter on ${g.corruption}`}>
      {Array.from({ length: 13 }, (_, n) => <span key={n} className={n === at || n === g.corruption ? 'on' : ''}>{n}<i className={n === at ? 'progress' : ''} /><i className={n === g.corruption ? 'corrupt' : ''} /></span>)}
    </span>
  );
};

export function FellowshipRow({ g, me }: { g: Game; me: Side }) {
  const [open, setOpen] = useState(false);
  const mine = me === FP, inMordor = g.mordor >= 0, state = g.hidden ? 'Hidden' : 'Revealed';
  const { dice, need, rerolls, chance } = nextHunt(g), percent = `${Math.round(chance * 100)}%`;
  const inside = companions(g), away = [...Array(CHARACTERS.length).keys()].filter((i) => gone(g, i)), road = Math.min(DIST[g.region]![MORANNON]!, DIST[g.region]![MINAS_MORGUL]!), left = road - g.progress;
  const They = mine ? 'You' : 'They';
  return (
    <>
      <button type="button" className="fellow" data-testid="fellowship" onClick={() => setOpen(true)}>
        <span><small>Fellowship, {state.toLowerCase()}</small><b>{inMordor ? `Mordor, step ${g.mordor}/5` : `${regionName(g.region)} +${g.progress}`}</b></span>
        <span><small>Guide</small><b>{short(g.guide)}</b></span>
        <span><small>Companions</small><b>{inside.length} of 7</b></span>
        <span><small>Next move</small><b>{!g.hidden ? 'Hide first' : inMordor ? 'Draws a tile' : `${percent} found`}</b></span>
      </button>
      {open && (
        <Sheet title="The Fellowship" onClose={() => setOpen(false)}>
          <p>Your board should look like this.</p>
          <Track g={g} />
          <p className="ftrack-key"><span><i className="progress" />Progress, <b>{state}</b> side up{inMordor && ' (it no longer moves along the track)'}</span><span><i className="corrupt" />Corruption</span></p>
          <dl className="fellow-facts">
            <dt>Where</dt>
            <dd>{inMordor ? <>On step <b>{g.mordor}</b> of 5 on the Mordor Track. At step 5 the Ring is destroyed.</>
              : <>The figure stands in <b>{regionName(g.region)}</b>. {g.progress > 0 ? <>The Ring-bearers have gone <b>{count(g.progress, 'step')}</b> since then, so they can turn up that many regions away.</> : 'They have not moved since.'}</>}</dd>
            {!inMordor && <>
              <dt>Way to Mordor</dt>
              <dd>{road === 0 ? 'At the gate. They may enter at the start of a turn.' : left > 0 ? <>At least <b>{count(left, 'more step')}</b> to Morannon or Minas Morgul, the two ways in.</> : <>Far enough to reach <b>{regionName(DIST[g.region]![MORANNON]! <= g.progress ? MORANNON : MINAS_MORGUL)}</b>, a way in.</>}</dd>
            </>}
            <dt>{state}</dt>
            <dd>{g.hidden ? 'It can move.' : 'It cannot move until a die is spent to hide it.'}</dd>
            <dt>Next move</dt>
            <dd>{inMordor ? 'Every step draws a Hunt tile, without a roll.'
              : dice === 0 ? 'The Hunt Box has no Shadow dice. While it is empty, a move cannot be found. The Shadow fills it each turn.'
                : <>About <b>{percent}</b> likely to be found{!g.hidden && ', once hidden again'}. The Shadow rolls <b>{count(dice, 'die').replace('dies', 'dice')}</b> and needs <b>{need === 6 ? 'a 6' : `${need} or more`}</b>{rerolls > 0 && <>, with {count(rerolls, 're-roll')} because its forces are close</>}.{g.huntFp === 0 && ' A second move this turn is riskier.'}</>}</dd>
            <dt>Corruption</dt>
            <dd><b>{g.corruption}</b> of 12. At 12 the Shadow wins.</dd>
            <dt>Guide</dt>
            <dd><b>{who(g.guide)}</b>. {mine ? 'The Guide’s card is on top, with a power you can use.' : 'The Guide’s card is on top, with a power they can use.'}</dd>
            <dt>Still with the Ring</dt>
            <dd>{inside.length ? <><ul className="fellow-list">{inside.map((i) => <li key={i}>{who(i)} <b>{CHARACTERS[i]!.level}</b></li>)}</ul>The number is the Level: how much Hunt damage they take in place of Corruption, if {They.toLowerCase()} give them up.</> : 'All have left. Only the Ring-bearers and Gollum remain.'}</dd>
            {away.length > 0 && <>
              <dt>Left for good</dt>
              <dd><ul className="fellow-list">{away.map((i) => <li key={i}>{who(i)}: <b>{g.chr[i]! >= 0 ? regionName(g.chr[i]!) : 'out of the game'}</b></li>)}</ul></dd>
            </>}
          </dl>
        </Sheet>
      )}
    </>
  );
}
