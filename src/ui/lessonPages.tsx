// Learn the game: short lessons, a picture and a few lines on each page. Everything is drawn for this project, and told
// in our own words; the page numbers are those of the rulebook (Second Edition). The examples are made up.

import type { ReactNode } from 'react';
import { SH, type Side } from '../engine/game/board';
import type { Face } from '../engine/game/state';
import type { Settlement } from '../engine/regions';
import { DieFace, Pips } from './dice';
import { FigureIcon, NationIcon, SettlementIcon, type FigureKind } from './icons';
import { PoliticsPicture } from './pictures';

export interface Page { id: string; title: string; picture: ReactNode; points: ReactNode[]; book?: string }
export interface Lesson { id: string; title: string; about: string; pages: Page[] }
type Cls = 'free' | 'shadow';

// ---- parts of the pictures ----------------------------------------------------------------------------------------------
const Tile = ({ side, head, n, children }: { side?: Cls | 'next'; head?: ReactNode; n?: number; children?: ReactNode }) => (
  <div className={`lp-tile${side ? ` ${side}` : ''}`}>{n !== undefined && <i className="lp-n">{n}</i>}{head && <b>{head}</b>}{children}</div>
);
const Grid = ({ cols, children }: { cols: 2 | 3; children: ReactNode }) => <div className={`lp-grid${cols === 3 ? ' three' : ''}`}>{children}</div>;
const Row = ({ children }: { children: ReactNode }) => <span className="lp-row">{children}</span>;
const Troop = ({ kind, side, n = 1, size = 26, gone }: { kind: FigureKind; side: Cls; n?: number; size?: number; gone?: boolean }) => (
  <span className={`lp-troop ${side}${gone ? ' gone' : ''}`}>{Array.from({ length: n }, (_, i) => <FigureIcon key={i} kind={kind} size={size} />)}</span>
);
const Place = ({ kind, side, flag }: { kind: Settlement; side: Cls; flag?: Cls }) => (
  <span className={`lp-place ${side}`}><SettlementIcon kind={kind} size={34} />{flag && <i className={`lp-flag ${flag}`} />}</span>
);
const Arrow = ({ down }: { down?: boolean }) => <svg className={`lp-arrow${down ? ' down' : ''}`} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg>;
const Ring = ({ size = 22 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden><circle cx="12" cy="12" r="7.5" fill="none" stroke="#c39a3a" strokeWidth="4" /></svg>;
const HuntTile = ({ children, kind = '' }: { children: ReactNode; kind?: string }) => <span className={`lp-hunt ${kind}`}>{children}</span>;
const EYE = <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" aria-hidden><path d="M2 12c3-4.7 6.5-7 10-7s7 2.3 10 7c-3 4.7-6.5 7-10 7s-7-2.3-10-7ZM12 6.5c1.8 3.7 1.8 7.3 0 11-1.8-3.7-1.8-7.3 0-11Z" /></svg>;
const Dice = ({ faces, side, size = 30 }: { faces: Face[]; side: Cls; size?: number }) => <Row>{faces.map((f, i) => <DieFace key={i} face={f} side={side} size={size} label={false} />)}</Row>;
/** Combat dice from 1 to 6; those that hit are filled. */
const Hits = ({ from, side }: { from: number; side: Cls }) => <span className="pips" role="img" aria-label={from === 6 ? 'Only a 6' : `${from} or more`}>{[1, 2, 3, 4, 5, 6].map((d) => <b key={d} className={`pip ${side}${d >= from ? ' high' : ''}`}>{d}</b>)}</span>;
const Track = ({ upTo, at }: { upTo: number; at: number }) => <span className="lp-track" role="img" aria-label={`Fellowship Track: the counter is on ${at}`}>{Array.from({ length: upTo + 1 }, (_, i) => <i key={i} className={i === at ? 'on' : ''}>{i}</i>)}</span>;
/** A road of regions: where the figure stands, and where it may stop. */
const Road = ({ stops }: { stops: { name: string; mark?: 'start' | 'stop' | 'no'; home?: boolean }[] }) => (
  <ol className="lp-road">{stops.map((s) => <li key={s.name} className={s.mark ?? ''}><i>{s.mark === 'start' || s.mark === 'stop' ? <Ring size={20} /> : s.home ? <SettlementIcon kind="stronghold" size={18} /> : null}</i><span>{s.name}</span></li>)}</ol>
);
const Doom = () => (
  <svg viewBox="0 0 120 64" width="120" height="64" aria-hidden>
    <path d="M4 62 40 30l14-20 12 4 8-3 10 20 32 31Z" fill="#46352f" /><path d="M54 10l12 4 8-3 3 7-7 5-5 9-5-9-8-5Z" fill="#e8743b" />
  </svg>
);

// ---- the pages -------------------------------------------------------------------------------------------------------------
const chance = (dice: number, need: number): number => Math.round(100 * (1 - ((need - 1) / 6) ** dice));
const B = ({ children }: { children: ReactNode }) => <b>{children}</b>;

export function lessons(me: Side): Lesson[] {
  const dark = me === SH, you = (free: string, shadow: string) => (dark ? shadow : free);
  const win: Page = {
    id: 'win', title: 'Four ways to win', book: '44',
    picture: (
      <Grid cols={2}>
        <Tile side="free" head={you('You win', 'They win')}><Doom /><span>The Ring reaches the <B>Crack of Doom</B> with less than 12 Corruption</span></Tile>
        <Tile side="shadow" head={you('The Shadow wins', 'You win')}><span className="lp-track"><i>10</i><i>11</i><i className="bad">12</i></span><span><B>12 Corruption</B>: the Ring-bearers give in</span></Tile>
        <Tile side="free" head={you('You win', 'They win')}><Row><Place kind="stronghold" side="shadow" flag="free" /><Place kind="stronghold" side="shadow" flag="free" /></Row><span><B>4 points</B> of the Shadow’s cities and Strongholds</span></Tile>
        <Tile side="shadow" head={you('The Shadow wins', 'You win')}><Row>{[0, 1, 2, 3, 4].map((i) => <Place key={i} kind="stronghold" side="free" flag="shadow" />)}</Row><span><B>10 points</B> of the Free Peoples’ cities and Strongholds</span></Tile>
      </Grid>
    ),
    points: [<>The two Ring endings stop the game <B>at once</B>.</>, <>Points are only checked when a <B>turn ends</B>. A city is worth 1, a Stronghold 2.</>],
  };
  const hunt: Page = {
    id: 'hunt', title: 'Every step wakes the Hunt', book: '40–41',
    picture: (
      <div className="lp-stack">
        <Tile side="shadow" head="The Hunt Box"><Row><DieFace face="army" side="shadow" size={34} label={false} /><DieFace face="eye" side="shadow" size={34} label={false} /></Row><span>Dice set aside, and every Eye rolled. Here: 2 Hunt dice</span></Tile>
        <div className="lp-table">
          <span>1st move</span><Hits from={6} side="shadow" />
          <span>2nd move</span><Hits from={5} side="shadow" />
          <span>3rd move</span><Hits from={4} side="shadow" />
        </div>
      </div>
    ),
    points: [
      <>After each step, {you('the Shadow rolls', 'you roll')} one die per Hunt die, <B>five at most</B>. One hit is enough.</>,
      <>Each die used to move goes into the Hunt Box, so the <B>next step that turn is easier to find</B>.</>,
      <>{you('The Shadow rolls', 'You roll')} one miss again for each of these where the figure stands: a Shadow Stronghold, a Shadow army, a Nazgûl.</>,
    ],
  };
  const odds: Page = {
    id: 'odds', title: you('The first step is fairly safe, the third is not', 'Patience pays: the third step is rarely safe'), book: '40–41',
    picture: (
      <table className="lp-odds">
        <thead><tr><th scope="col">Hunt dice</th>{[1, 2, 3, 4, 5].map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>{['1st move', '2nd move', '3rd move'].map((t, i) => <tr key={t}><th scope="row">{t}</th>{[1, 2, 3, 4, 5].map((d) => { const p = chance(d, 6 - i); return <td key={d} style={{ background: `rgba(178, 58, 44, ${(p / 100) * 0.62})` }}>{p}%</td>; })}</tr>)}</tbody>
      </table>
    ),
    points: [
      <>The chance that the Fellowship is found, before any second rolls.</>,
      you('Few Hunt dice? A good turn to move twice. Many? Move once, or not at all.', 'More than five Hunt dice add nothing to these rolls. In Mordor, though, every die counts.'),
      <>Dice in the Hunt Box are dice that do not attack {you('your cities', 'cities')}.</>,
    ],
  };
  const damage: Page = {
    id: 'damage', title: you('Found: choose who pays', 'Found: they choose who pays'), book: '41–42',
    picture: (
      <div className="lp-stack">
        <Row><HuntTile>3</HuntTile><span>A tile is drawn. This one does <B>3 damage</B></span></Row>
        <Grid cols={3}>
          <Tile head="Lose the Guide"><span className="lp-person">3</span><span>Strider is Level 3: he takes it all</span></Tile>
          <Tile head="Lose one by lot"><span className="lp-person">1</span><span>A Hobbit takes 1. The other 2 become Corruption</span></Tile>
          <Tile head="Lose nobody"><span className="lp-track"><i className="bad">+3</i></span><span>All 3 become Corruption</span></Tile>
        </Grid>
        <Row><HuntTile kind="eye">{EYE}</HuntTile><span>An <B>Eye</B> does as much damage as the dice that hit</span></Row>
      </div>
    ),
    points: [
      <>A Companion who is lost is <B>out of the game</B>, even if the damage was less than their Level.</>,
      <>Some tiles also <B>reveal</B> the Fellowship. The app draws the tile and tells you.</>,
      <>At <B>12 Corruption</B> the Shadow wins at once.</>,
    ],
  };
  const found: Page = {
    id: 'found', title: you('Show yourself, or be found', 'They show themselves, or you find them'), book: '38–39',
    picture: (
      <div className="lp-stack">
        <Tile side="free" head={`${you('You declare', 'They declare')}, with the counter on 4`}>
          <Road stops={[{ name: 'Lórien', mark: 'start' }, { name: 'Parth Celebrant' }, { name: 'Eastemnet' }, { name: 'Drúadan Forest' }, { name: 'Minas Tirith', mark: 'stop' }]} />
          <span>Heal 1 Corruption, wake Gondor, and <B>stay hidden</B></span>
        </Tile>
        <Tile side="shadow" head="The Hunt reveals them, on 4">
          <Road stops={[{ name: 'Lórien', mark: 'start' }, { name: 'Parth Celebrant' }, { name: 'Eastemnet' }, { name: 'Drúadan Forest', mark: 'stop' }, { name: 'Minas Tirith', mark: 'no', home: true }]} />
          <span>They cannot stop in their own city or Stronghold, and <B>must hide</B> before moving on</span>
        </Tile>
      </div>
    ),
    points: [
      <>{you('You may declare', 'They may declare')} once a turn, before the dice are rolled.</>,
      <>Hiding costs a Character die, and is not a move.</>,
      <>Revealed on a road through a Shadow Stronghold, they draw <B>one more tile</B>.</>,
    ],
  };
  const armies: Page = {
    id: 'armies', title: 'Armies go one region at a time', book: '26–28',
    picture: (
      <Grid cols={2}>
        <Tile head={<><DieFace face={dark ? 'army' : 'muster_army'} side={you('free', 'shadow') as Cls} size={26} label={false} /> Army</>}><Row><Troop kind="regular" side={you('free', 'shadow') as Cls} n={2} /><Arrow /></Row><Row><Troop kind="elite" side={you('free', 'shadow') as Cls} /><Arrow /></Row><span>Two armies move one region each, <B>or</B> one attacks</span></Tile>
        <Tile head={<><DieFace face="character" side={you('free', 'shadow') as Cls} size={26} label={false} /> Character</>}><Row><Troop kind="regular" side={you('free', 'shadow') as Cls} n={2} /><Troop kind={dark ? 'nazgul' : 'leader'} side={you('free', 'shadow') as Cls} /><Arrow /></Row><span>One army with {you('a Leader or Companion', 'a Nazgûl or Minion')} moves <B>or</B> attacks</span></Tile>
        <Tile head={<><DieFace face="muster" side={you('free', 'shadow') as Cls} size={26} label={false} /> Muster: one of these</>}>
          <Row><Troop kind="elite" side={you('free', 'shadow') as Cls} /><small>or</small><Troop kind="regular" side={you('free', 'shadow') as Cls} n={2} /></Row>
          <Row><Troop kind={dark ? 'nazgul' : 'leader'} side={you('free', 'shadow') as Cls} n={2} /><small>or</small><Troop kind="regular" side={you('free', 'shadow') as Cls} /><Troop kind={dark ? 'nazgul' : 'leader'} side={you('free', 'shadow') as Cls} /></Row>
          <span>Two figures always go to <B>two different places</B></span>
        </Tile>
        <Tile head="The lost">{dark ? <Row><Troop kind="regular" side="shadow" gone /><Arrow /><Troop kind="regular" side="shadow" /></Row> : <Row><Troop kind="regular" side="free" n={2} gone /></Row>}<span>{dark ? <>Your dead can <B>come back</B> as new troops. Theirs never do</> : <>Your dead are <B>gone for good</B>. The Shadow’s come back</>}</span></Tile>
      </Grid>
    ),
    points: [<><B>Ten units</B> at most in one region.</>, <>An enemy army is in the way? Then you must attack it.</>, you('Your dice show the Army banner only together with the Muster helmet.', 'Nazgûl may fly alone. They are not units: on their own they cannot hold a region.')],
  };
  const heroes: Page = dark ? {
    id: 'heroes', title: 'Three Minions, three more dice', book: '24–25',
    picture: (
      <Grid cols={3}>
        <Tile head="Saruman"><Row><NationIcon nation="isengard" size={22} /><B>+1 die</B></Row><span>When <B>Isengard</B> is At War. He never leaves Orthanc</span></Tile>
        <Tile head="The Witch-king"><Row><Troop kind="nazgul" side="shadow" /><B>+1 die</B></Row><span>When <B>Sauron</B> and one of their nations are At War. He wakes all their nations</span></Tile>
        <Tile head="Mouth of Sauron"><Row><NationIcon nation="sauron" size={22} /><B>+1 die</B></Row><span>When the Ring is <B>in Mordor</B>, or all their nations are At War</span></Tile>
      </Grid>
    ),
    points: [<>Each costs a <B>Muster</B> die, and gives one more Action die every turn from the next.</>, <>A Character die flies <B>all</B> your Nazgûl at once, as far as you like.</>, <>Nazgûl cannot land in a Stronghold the Free Peoples hold, unless you besiege it.</>],
  } : {
    id: 'heroes', title: 'Each Companion must stay or go', book: '19, 24–25, 39',
    picture: (
      <Grid cols={2}>
        <Tile head="Stay with the Ring"><Row>{[3, 2, 1].map((l) => <span key={l} className="lp-person">{l}</span>)}<Ring /></Row><span>They can take the Hunt’s damage. But each one lets the Shadow set aside one more Hunt die</span></Tile>
        <Tile head="Go out and help"><Row><span className="lp-person">2</span><Arrow /><Place kind="stronghold" side="free" /></Row><span>They wake nations and lead armies. They can <B>never come back</B></span></Tile>
        <Tile side="next" head="Strider to Aragorn"><Row><DieFace face="will" side="free" size={28} label={false} /><Arrow /><B>+1 die</B></Row><span>In Minas Tirith, Dol Amroth or Pelargir</span></Tile>
        <Tile side="next" head="Gandalf the White"><Row><DieFace face="will" side="free" size={28} label={false} /><Arrow /><B>+1 die</B></Row><span>Once Gandalf the Grey has left or died, and a Minion has come</span></Tile>
      </Grid>
    ),
    points: [<>On leaving they go as far as the <B>counter plus their Level</B>. A group uses its highest Level.</>, <>Aragorn and Gandalf the White each cost a <B>Will of the West</B> and give one more die every turn from the next.</>],
  };

  const main: Lesson[] = [
    { id: 'goal', title: 'What it is about', about: 'Two races, and how they end', pages: [
      { id: 'race', title: 'Two races at once', book: '3 and 44',
        picture: (
          <div className="lp-stack">
            <Tile side="free" head={you('Your race', 'The Free Peoples’ race')}><Row><Ring size={30} /><span className="lp-dots" /><Doom /></Row><span>Carry the Ring to <B>Mount Doom</B>, in secret</span></Tile>
            <Tile side="shadow" head={you('The Shadow’s race', 'Your race')}><Row><Troop kind="regular" side="shadow" n={3} /><Troop kind="elite" side="shadow" /><span className="lp-dots" /><Place kind="city" side="free" /><Place kind="stronghold" side="free" flag="shadow" /></Row><span><B>Conquer</B> cities and Strongholds, or find the Ring</span></Tile>
          </div>
        ),
        points: dark ? [<>You have <B>more dice and more troops</B>, and your dead come back. Time is against you: every turn the Ring comes closer.</>, <>Do both: a strong Hunt slows the Ring while your armies march.</>]
          : [<>Every step of the Ring risks <B>Corruption</B>. Waiting costs you cities.</>, <>Your armies have one main job: <B>buy time</B> until the Ring gets there.</>] },
      win,
      { id: 'pieces', title: 'Know these at a glance', book: '7–11',
        picture: (
          <div className="lp-stack">
            <Grid cols={3}>
              <Tile head="Town"><Place kind="town" side="free" /><span>0 points. No help in battle</span></Tile>
              <Tile head="City"><Place kind="city" side="free" /><span>1 point. Hard to attack at first</span></Tile>
              <Tile head="Stronghold"><Place kind="stronghold" side="free" /><span>2 points. Defenders can hide inside</span></Tile>
            </Grid>
            <Grid cols={2}>
              <Tile head="Regular"><Row><Troop kind="regular" side="free" /><Troop kind="regular" side="shadow" /></Row><span>One hit removes it</span></Tile>
              <Tile head="Elite"><Row><Troop kind="elite" side="free" /><Troop kind="elite" side="shadow" /></Row><span>Takes two hits</span></Tile>
              <Tile head="Leader"><Troop kind="leader" side="free" /><span>Free Peoples only. Rolls misses again. Never alone</span></Tile>
              <Tile head="Nazgûl"><Troop kind="nazgul" side="shadow" /><span>The Shadow’s leaders. They fly, even alone</span></Tile>
            </Grid>
          </div>
        ),
        points: [<>These are the signs you see on the app’s map: blue for the Free Peoples, red for the Shadow.</>, <>You bring in new troops in <B>towns, cities and Strongholds</B> of their own nation.</>] },
    ] },
    { id: 'turn', title: 'A turn and its dice', about: 'Six steps, and what each die can do', pages: [
      { id: 'turn', title: 'Six steps, but the fifth is the game', book: '18–19',
        picture: (
          <Grid cols={3}>
            <Tile n={1} head="Dice and cards"><span>Take your dice back, draw 2 cards</span></Tile>
            <Tile n={2} head="Fellowship"><span>{you('Show where it is, if you like', 'They may show where it is')}</span></Tile>
            <Tile n={3} head="Hunt"><span>{you('The Shadow sets dice aside', 'You set dice aside')}</span></Tile>
            <Tile n={4} head="Roll"><span>Eyes join the Hunt</span></Tile>
            <Tile n={5} side="next" head="Actions"><Row><DieFace face="character" side="free" size={24} label={false} /><DieFace face="army" side="shadow" size={24} label={false} /><DieFace face="event" side="free" size={24} label={false} /></Row><span>One die each, in turns</span></Tile>
            <Tile n={6} head="Points"><span>4 or 10? Then the war is won</span></Tile>
          </Grid>
        ),
        points: [<>One card from each of your two decks. Hold <B>six at most</B>.</>, <>The app leads you through these steps, and does the other side’s part.</>,
          ...(dark ? [<>Set aside at most one Hunt die for each Companion still with the Ring.</>] : [])] },
      { id: 'dice', title: 'Your dice decide what you may do', book: '20–21',
        picture: (
          <ul className="lp-dice">
            {(dark ? [
              ['character', 'Character', 'Fly Nazgûl and move Minions, or move or attack with one army that has one'],
              ['army', 'Army', 'Move two armies, or attack with one'],
              ['muster', 'Muster', 'Bring in troops or a Minion, or push a nation towards war'],
              ['muster_army', 'Muster/Army', 'Use it as either of those two'],
              ['event', 'Event', 'Draw a card, or play any card'],
              ['eye', 'Eye', 'Goes straight to the Hunt Box'],
            ] : [
              ['character', 'Character (two faces)', 'Move or hide the Fellowship, send Companions, or move or attack with one army that has a Leader or Companion'],
              ['muster', 'Muster', 'Bring in troops, or push a nation towards war'],
              ['muster_army', 'Muster/Army', 'Any Muster action, or move two armies, or attack with one'],
              ['event', 'Event', 'Draw a card, or play any card'],
              ['will', 'Will of the West', 'Use it as any other face, or bring Aragorn or Gandalf the White'],
            ]).map(([f, t, d]) => <li key={f}><DieFace face={f as Face} side={you('free', 'shadow') as Cls} size={42} label={false} /><span><b>{t}</b>{d}</span></li>)}
          </ul>
        ),
        points: [<>You start with <B>{you('4', '7')} dice</B> and can have up to {you('6', '10')}.</>, <>Character, Army and Muster dice can also play a card with the same sign.</>] },
      { id: 'alternate', title: 'One die each, in turns', book: '19 and 21',
        picture: (
          <div className="lp-stack">
            <div className="lp-turns">{(['free', 'shadow', 'free', 'shadow', 'free', 'shadow', 'free', 'shadow', 'shadow', 'shadow'] as Cls[]).map((c, i) => <i key={i} className={c}>{i + 1}</i>)}</div>
            <Row><span className="lp-key free" />{you('You', 'They')}<span className="lp-key shadow" />{you('The Shadow', 'You')}<small>4 dice against 6</small></Row>
            <Row><span className="lp-ringrow"><Ring /><Ring /><Ring /></span><Arrow /><DieFace face="event" side="free" size={28} label={false} /><Arrow /><DieFace face="character" side="free" size={28} label={false} /></Row>
          </div>
        ),
        points: [<>The Free Peoples go <B>first</B>. The side with more dice acts alone at the end.</>,
          <>With fewer dice left than the other side, you may <B>pass</B> and wait.</>,
          dark ? <>The Free Peoples have three Elven Rings. Each one they use <B>comes to you</B>, and you can use it once.</> : <>An <B>Elven Ring</B> turns one die to another face, but never to Will of the West. One a turn, and the Shadow gets it afterwards.</>] },
    ] },
    { id: 'ring', title: 'The Ring and the Hunt', about: 'Moving unseen, and being found', pages: [
      { id: 'secret', title: 'The Fellowship moves without moving', book: '37–38',
        picture: (
          <div className="lp-stack">
            <Row><DieFace face="character" side="free" size={34} label={false} /><Arrow /><Track upTo={5} at={2} /></Row>
            <Road stops={[{ name: 'Lórien', mark: 'start' }, { name: 'Parth Celebrant?' }, { name: 'Eastemnet?' }]} />
          </div>
        ),
        points: [<>A step moves only the <B>counter</B>. The figure stays where it was last seen.</>, <>Counter on 2: they are anywhere <B>up to 2 regions</B> away. Nobody has decided yet, not even {you('you', 'them')}.</>, <>The figure moves when the Fellowship is <B>declared or found</B>. Then the counter goes back to 0.</>] },
      hunt, odds, damage, found,
    ] },
    { id: 'war', title: 'Nations and armies', about: 'From peace to war', pages: [
      { id: 'politics', title: 'No nation starts At War', book: '34–35', picture: <PoliticsPicture />,
        points: [<>Only a nation <B>At War</B> can attack, bring in troops with dice, or cross into another nation’s land.</>, <>A <B>Passive</B> nation is asleep: it can come closer, but never reach At War.</>, <>Anyone may defend, asleep or not.</>] },
      { id: 'wake', title: 'First awake, then At War', book: '34–35',
        picture: (
          <div className="lp-stack">
            <Tile head={you('What wakes your nation', 'What wakes one of their nations')}>
              <Grid cols={2}>
                <Row><Ring /><Place kind="city" side="free" /><span>The Fellowship is <B>declared</B> there</span></Row>
                <Row><span className="lp-person">2</span><Place kind="stronghold" side="free" /><span>The right <B>Companion</B> arrives</span></Row>
                <Row><Troop kind="regular" side="shadow" n={2} size={22} /><span>A Shadow army <B>enters</B> its land</span></Row>
                <Row><Troop kind="regular" side="free" size={22} /><Troop kind="elite" side="shadow" size={22} /><span>Its troops are <B>attacked</B></span></Row>
              </Grid>
            </Tile>
            <Tile head="What moves a nation one step">
              <Grid cols={3}>
                <Row><DieFace face="muster" side={you('free', 'shadow') as Cls} size={26} label={false} /><span>A Muster die</span></Row>
                <Row><Troop kind="elite" side="shadow" size={22} /><span>Each attack on it</span></Row>
                <Row><Place kind="town" side="free" flag="shadow" /><span>Each place it loses</span></Row>
              </Grid>
            </Tile>
          </div>
        ),
        points: dark ? [<>Your own nations are awake from the start. <B>Isengard and Sauron</B> need one step, the Southrons & Easterlings two.</>, <>Every attack pushes its victim closer to war. Strike with enough troops to finish it.</>]
          : [<>Gandalf, Merry and Pippin can wake <B>any</B> nation, and so can Aragorn later. The others wake only their own people; Strider wakes the North.</>, <>Gondor is two steps from war, the others three. Start early.</>] },
      armies,
    ] },
    { id: 'battle', title: 'Battles', about: 'Five steps, again and again', pages: [
      { id: 'battle', title: 'The five steps of a round', book: '28–31',
        picture: (
          <ol className="lp-steps">
            <li><i>1</i><span className={`lp-card ${you('free', 'shadow')}`} /><span><b>Card</b>Play a Combat card, if you like</span></li>
            <li><i>2</i><Pips dice={[3, 5, 6]} side={you('free', 'shadow') as Cls} /><span><b>Roll</b>One die per unit, five at most. 5 and 6 hit</span></li>
            <li><i>3</i><Troop kind={dark ? 'nazgul' : 'leader'} side={you('free', 'shadow') as Cls} /><span><b>Roll again</b>One miss for each point of Leadership</span></li>
            <li><i>4</i><Troop kind="regular" side={you('free', 'shadow') as Cls} gone /><span><b>Losses</b>A hit removes a Regular, or turns an Elite into one</span></li>
            <li><i>5</i><Arrow /><span><b>Stop or go</b>The attacker may stop. If not, the defender may retreat</span></li>
          </ol>
        ),
        points: [<>Both sides roll at the same time.</>, <>The app counts the hits. You roll your own dice and choose your losses.</>] },
      { id: 'example', title: 'One round, played out', book: '28–30',
        picture: (
          <div className="lp-stack">
            <Tile side="shadow" head="The Shadow attacks"><Row><Troop kind="regular" side="shadow" n={6} size={22} /><Troop kind="nazgul" side="shadow" size={22} /></Row><Row><Pips dice={[2, 5, 1, 4, 3]} side="shadow" /></Row><Row><small>Six units, five dice. The Nazgûl rolls one miss again:</small><Pips dice={[6]} side="shadow" /></Row><b className="lp-sum">2 hits</b></Tile>
            <Tile side="free" head="The Free Peoples defend"><Row><Troop kind="regular" side="free" n={2} size={22} /><Troop kind="elite" side="free" size={22} /><Troop kind="leader" side="free" size={22} /></Row><Row><Pips dice={[6, 2, 3]} side="free" /></Row><Row><small>Three units, three dice. The Leader rolls one miss again:</small><Pips dice={[4]} side="free" /></Row><b className="lp-sum">1 hit</b></Tile>
          </div>
        ),
        points: [<>The Shadow loses 1 Regular, and still has five units: <B>five dice</B> next round.</>, <>The defenders could lose both Regulars, and roll <B>one die</B> next round. Or lose one Regular and turn the Elite into a Regular: <B>two dice</B>.</>, <>Leaders and Nazgûl are not units. They add no dice.</>] },
      { id: 'siege', title: 'Walls decide how long you last', book: '31–32',
        picture: (
          <div className="lp-table walls">
            <span /><small>Attacker hits on</small><small>Defender hits on</small>
            <span><Place kind="town" side="free" />Open ground, town</span><Hits from={5} side="shadow" /><Hits from={5} side="free" />
            <span><Place kind="city" side="free" />City or Fortification, first round</span><Hits from={6} side="shadow" /><Hits from={5} side="free" />
            <span><Place kind="stronghold" side="free" />Inside a Stronghold, always</span><Hits from={6} side="shadow" /><Hits from={5} side="free" />
          </div>
        ),
        points: [<>Defenders may fall back into a <B>Stronghold</B> before any round. Only five units fit.</>, <>A siege battle lasts <B>one round</B>. To go on, the attacker turns an Elite into a Regular.</>, <>A besieged Stronghold gives no points until its last defender is gone.</>] },
    ] },
    { id: 'more', title: you('Cards, Companions and Mordor', 'Cards, Minions and Mordor'), about: 'The rest of what you need', pages: [
      { id: 'cards', title: 'Every card has two uses', book: '22–23',
        picture: (
          <div className="lp-two">
            <div className={`lp-bigcard ${you('free', 'shadow')}`}><span><b>Event</b>Top half</span><span><b>Combat</b>Bottom half</span></div>
            <div className="lp-stack"><Tile head="As an Event"><Row><DieFace face="event" side={you('free', 'shadow') as Cls} size={28} label={false} /></Row><span>Costs an Event die, or a die with the card’s own sign</span></Tile><Tile head="In battle"><span><B>Free</B>. One each round, if you meet its condition</span></Tile></div>
          </div>
        ),
        points: [<>Use one half, then discard the card. A few stay on the table instead.</>, <>The <B>Character</B> deck is mostly about the Ring and the heroes, the <B>Strategy</B> deck about armies and nations.</>, <>Six cards at most. Your decks are never shuffled again.</>] },
      heroes,
      { id: 'mordor', title: 'Mordor is five steps, and each one hurts', book: '39 and 43',
        picture: (
          <div className="lp-mordor">
            <ol>{['Start', '1', '2', '3', '4', 'Doom'].map((t, i) => <li key={t} className={i === 5 ? 'doom' : i === 0 ? 'on' : ''}><i>{i === 0 ? <Ring size={18} /> : t}</i></li>)}</ol>
            <Grid cols={2}>
              <Tile head="Always a tile"><HuntTile>2</HuntTile><span>No Hunt roll. Every step draws one</span></Tile>
              <Tile head="Eyes hit harder"><HuntTile kind="eye">{EYE}</HuntTile><span>As much damage as all dice in the Hunt Box</span></Tile>
              <Tile head="Stop"><HuntTile kind="stop">1</HuntTile><span>A Stop sign: take the damage, and stay where you are</span></Tile>
              <Tile head="Waiting costs too"><span className="lp-track"><i className="bad">+1</i></span><span>1 Corruption for a turn without moving or hiding</span></Tile>
            </Grid>
          </div>
        ),
        points: [<>The way in is <B>Morannon or Minas Morgul</B>, at the start of a turn.</>, you('Come with little Corruption, and with Companions left to take the damage. They cannot leave any more.', 'Fill the Hunt Box now: every die in it makes the Eyes worse. Your red tiles come in here too.')] },
    ] },
    { id: 'first', title: 'A sample first turn', about: 'What you might do with your first dice', pages: [dark ? {
      id: 'first', title: 'Your first turn might go like this',
      picture: (
        <ol className="lp-steps">
          <li><i>1</i><HuntTile kind="eye">{EYE}</HuntTile><span><b>Set 2 dice aside to hunt</b>You roll the other five. One Eye joins them: 3 Hunt dice</span></li>
          <li><i>2</i><Pips dice={[2, 4, 6]} side="shadow" /><span><b>They move, you hunt</b>Three dice need a 6: a {chance(3, 6)}% chance</span></li>
          <li><i>3</i><DieFace face="muster" side="shadow" size={34} label={false} /><span><b>Push Isengard one step</b>It is now At War</span></li>
          <li><i>4</i><DieFace face="muster_army" side="shadow" size={34} label={false} /><span><b>Bring in Saruman</b>From next turn you have 8 dice</span></li>
          <li><i>5</i><DieFace face="character" side="shadow" size={34} label={false} /><span><b>Fly the Nazgûl</b>To the armies that will strike first</span></li>
          <li><i>6</i><DieFace face="event" side="shadow" size={34} label={false} /><span><b>Draw a card</b>You hold only two, so there is room</span></li>
        </ol>
      ),
      points: [<>The Free Peoples act between your dice.</>, <>A made-up example: one good way, not the only one. <B>Suggest a move</B> helps whenever you are stuck.</>],
    } : {
      id: 'first', title: 'Your first turn might go like this',
      picture: (
        <ol className="lp-steps">
          <li><i>1</i><Dice faces={['character', 'muster', 'event', 'character']} side="free" size={28} /><span><b>You roll these four</b>The Shadow has 2 dice in the Hunt</span></li>
          <li><i>2</i><DieFace face="character" side="free" size={34} label={false} /><span><b>Move the Fellowship</b>The counter goes to 1. Two Hunt dice need a 6: a {chance(2, 6)}% risk</span></li>
          <li><i>3</i><DieFace face="muster" side="free" size={34} label={false} /><span><b>Push Gondor one step</b>One step from war. It is still asleep, so it stops there</span></li>
          <li><i>4</i><DieFace face="event" side="free" size={34} label={false} /><span><b>Draw a card</b>You hold only two, so there is room</span></li>
          <li><i>5</i><DieFace face="character" side="free" size={34} label={false} /><span><b>Now choose</b>Move again, at a {chance(2, 5)}% risk, or send a Companion to wake a nation</span></li>
        </ol>
      ),
      points: [<>The Shadow acts after each of your dice, then plays the rest of its own.</>, <>A made-up example: one good way, not the only one. <B>Suggest a move</B> helps whenever you are stuck.</>],
    }] },
    { id: 'quick', title: 'Quick refresher', about: 'One page, and eight rules easy to miss', pages: [
      { id: 'quick', title: 'The game on one page',
        picture: (
          <Grid cols={2}>
            <Tile head="Each turn"><ol className="lp-list"><li>Dice back, draw 2 cards</li><li>{you('Declare the Fellowship?', 'They may declare')}</li><li>{you('The Shadow sets Hunt dice', 'Set Hunt dice: one per Companion at most')}</li><li>Roll. Eyes to the Hunt</li><li>One die each, {you('you', 'they')} first</li><li>Points: 4 or 10?</li></ol></Tile>
            <Tile head="The Ring"><ul className="lp-list"><li>Must be hidden to move</li><li>Found on 6, then 5, then 4</li><li>Damage: a Companion, or Corruption</li><li>Declared in a safe city: heal 1</li><li>12 Corruption: the Shadow wins</li></ul></Tile>
            <Tile head="Battle"><ul className="lp-list"><li>Card, roll, roll again, losses, stop or go</li><li>Five dice at most. 5 and 6 hit</li><li>City: attacker needs 6 in round one</li><li>Siege: attacker always needs 6</li><li>Ten units in a region, five in a siege</li></ul></Tile>
            <Tile side="next" head="No idea what to do?"><ul className="lp-list">{(dark ? ['Muster: the next nation to war, or a Minion', 'Army: bring two armies closer', 'Character: Nazgûl to your strongest army', 'Event: draw a card'] : ['Character: move, if the Hunt is small', 'Muster: push the nation in most danger', 'Event: draw a card', 'Will of the West: keep it for Aragorn or Gandalf']).map((t) => <li key={t}>{t}</li>)}</ul></Tile>
          </Grid>
        ),
        points: [] },
      { id: 'miss', title: 'Eight rules easy to miss', book: '24–42',
        picture: (
          <Grid cols={2}>
            {((dark ? [
              ['Hunt dice have a limit', 'One for each Companion still with the Ring.'],
              ['Nazgûl need a landing place', 'Not a Stronghold the Free Peoples hold, unless you besiege it.'],
              ['Friends do not help', 'Troops of a nation at peace cannot attack, even beside others At War.'],
              ['An attack takes the whole die', 'An Army die moves two armies, but attacks with one.'],
            ] : [
              ['Hiding is not moving', 'Hide with one die, then move with another.'],
              ['Leaders add no dice', 'They only let you roll misses again.'],
              ['Sleeping nations can still step forward', 'Only the last step is closed to them.'],
              ['An attack takes the whole die', 'An Army action moves two armies, but attacks with one.'],
            ]) as [string, string][]).concat([
              ['Two recruits, two places', 'You cannot put both in the same one.'],
              ['A siege needs a survivor', 'With no attackers left, nothing is captured.'],
              ['An army on the figure matters', 'Where the Ring-bearers were last seen it gives the Hunt a second roll. So does a Nazgûl.'],
              ['Extra damage still counts', 'Lose a Level 1 Hobbit to a 3, and 2 become Corruption.'],
            ]).map(([t, d]) => <Tile key={t} head={t}><span>{d}</span></Tile>)}
          </Grid>
        ),
        points: [] },
    ] },
  ];
  return main;
}
/** The picture that goes with each chapter of the guide. */
export const PICTURE_OF: Record<string, string> = { win: 'win', turn: 'turn', dice: 'dice', fellowship: 'secret', hunt: 'hunt', battle: 'battle', siege: 'siege', politics: 'politics', mordor: 'mordor', dicehints: 'miss' };
export const pagesOf = (me: Side): Page[] => lessons(me).flatMap((l) => l.pages);
