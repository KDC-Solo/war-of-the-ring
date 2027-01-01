import { useCallback, useEffect, useMemo, useState } from 'react';
import { NATION_NAME, REGIONS, REGION_IDS, region } from '../engine/regions';
import { BoardMap, type Marks } from './BoardMap';
import { boardView } from './boardView';
import { Icon, SettlementIcon } from './icons';
import { Begin, PlayFlow } from './PlayFlow';
import { RegionCard } from './RegionCard';
import { idOf } from '../engine/game/describe';
import { LessonSheet } from './Lessons';
import { SetupFlow, placeByTap } from './SetupFlow';
import { Sheet } from './Sheet';
import { useGame } from './useGame';
import { Expansions } from './Expansions';
import { GuideSheet, Welcome } from './Guide';
import { HistorySheet } from './HistorySheet';
import { Saves } from './Saves';
import { TEXT_SIZES, canStayAwake, useKeepAwake, useLearning, useSitting, useTextSize, type Sitting } from './settings';
import { usePlay, type Play } from './usePlay';
import { useNewVersion, useScreen, type Screen } from './useScreen';

const THEME_KEY = 'wotr.theme';
type Theme = 'light' | 'dark';

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const t = localStorage.getItem(THEME_KEY);
      if (t === 'light' || t === 'dark') return t;
    } catch { /* storage off: follow the device */ }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const flip = () => {
    const t = theme === 'dark' ? 'light' : 'dark';
    setTheme(t);
    try { localStorage.setItem(THEME_KEY, t); } catch { /* fine for this visit */ }
  };
  return { theme, flip };
}

export function App() {
  const game = useGame();
  const { s, commit } = game;
  const play = usePlay();
  const { theme, flip } = useTheme();
  const screen = useScreen(), newer = useNewVersion();
  const [marks, setMarks] = useState<Marks | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [found, setFound] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'menu' | 'find' | 'history' | 'undo' | null>(null);
  const [guide, setGuide] = useState<string | null>(null);
  /** The lesson page on screen; '' is the list of lessons. */
  const [lesson, setLesson] = useState<string | null>(null);
  const learning = useLearning();
  /** Something from the history, shown on the map. */
  const [past, setPast] = useState<{ marks: Marks; title: string } | null>(null);
  /** A place from the list of board changes, pointed out on the map. */
  const [spot, setSpot] = useState<number | null>(null);
  const text = useTextSize(), awake = useKeepAwake(), sitting = useSitting();
  const [folded, setFolded] = useState(false);

  const view = useMemo(() => (play.table ? boardView(play.table.g) : s), [play.table, play.beat, s]);

  useEffect(() => { setPast(null); setSpot(null); }, [play.beat]);

  const select = (id: string | null) => {
    setSpot(null);
    // While something is being asked, the lit regions are the answers.
    if (id && marks?.pick && !past && !found && (marks.anywhere || marks.regions.includes(id))) { setSelected(null); return marks.pick(id); }
    const placed = id && placeByTap(s, marks, id);
    if (placed) return commit(placed);
    setFound(null);
    setSelected(id === selected ? null : id);
  };
  const goTo = useCallback((id: string) => {
    setSpot(null);
    setSelected(id);
    setFound(id);
    setSheet(null);
  }, []);
  const close = () => { setSelected(null); setFound(null); };

  // Finding a region moves the view there, but leaves the setup marks alone.
  const shown: Marks | null = found ? { ...(marks ?? { regions: [] }), focus: [found, ...region(found).adjacent], key: `find-${found}` } : spot !== null ? { ...(marks ?? { regions: [] }), focus: [idOf(spot), ...region(idOf(spot)).adjacent], key: `spot-${spot}` } : past?.marks ?? marks;

  // Your own move is shown on the board as it was before the answer to it.
  const shownView = (play.table && shown?.view) || view;
  const me = play.table ? play.table.me : s.side === 'shadow' ? 1 : 0;
  return (
    <div className={`app${folded ? ' folded' : ''}`}>
      <header className="ribbon">
        <span className="brand">War of the Ring <small>Solo</small></span>
        <button type="button" className="icon-btn" onClick={() => setSheet('find')} aria-label="Find a region"><Icon name="search" /></button>
        <button type="button" className="icon-btn" onClick={play.table ? () => setSheet('undo') : game.undo} disabled={play.table ? !play.table.canUndo : !game.canUndo} aria-label="Undo"><Icon name="undo" /></button>
        {play.table && <button type="button" className="icon-btn" onClick={() => setSheet('history')} aria-label="History"><Icon name="history" /></button>}
        <button type="button" className="icon-btn" onClick={() => setGuide('')} aria-label="How to play"><Icon name="help" /></button>
        {screen.canFull && <button type="button" className="icon-btn wide-only" onClick={screen.flipFull} aria-label={screen.full ? 'Leave full screen' : 'Full screen'}><Icon name={screen.full ? 'unfull' : 'full'} /></button>}
        <button type="button" className="icon-btn" onClick={() => setSheet('menu')} aria-label="Menu"><Icon name="menu" /></button>
      </header>
      {newer && <button type="button" className="newer" onClick={() => location.reload()}>New version ready. <b>Update</b></button>}
      <BoardMap state={shownView} marks={shown} spot={spot === null ? null : idOf(spot)} selected={selected} onSelect={select} textScale={text.scale}>
        {past && <button type="button" className="past" onClick={() => setPast(null)}>{past.title}<Icon name="close" size={18} /></button>}
      </BoardMap>
      <aside className="panel" aria-label="Current step">
        <button type="button" className="fold" onClick={() => setFolded(!folded)} aria-expanded={!folded} aria-label={folded ? 'Show the current step' : 'Make room for the map'}>
          <Icon name={folded ? 'up' : 'down'} size={18} />{folded && (s.stage === 'setup' && !play.table ? 'Back to setup' : 'Back to the game')}
        </button>
        {/* A game in progress comes first: it may have come from a file, on a device that never did the setup. */}
        {play.table ? <PlayFlow spot={spot} onSpot={(r) => { close(); setPast(null); setSpot(r === spot ? null : r); }} play={play} onMarks={setMarks} sitting={sitting} onGuide={setGuide} onLearn={setLesson} /> : s.stage === 'setup' ? <SetupFlow game={game} onMarks={setMarks} onLearn={setLesson} /> : <Begin onLearn={setLesson} side={s.side ?? 'free'} onStart={play.start} />}
      </aside>
      {selected && <RegionCard id={selected} state={shownView} onClose={close} onGo={goTo} />}
      {sheet === 'find' && <FindSheet onClose={() => setSheet(null)} onPick={goTo} />}
      {sheet === 'undo' && play.table && <UndoSheet play={play} onClose={() => setSheet(null)} />}
      {sheet === 'history' && play.table && <HistorySheet me={play.table.me} history={play.table.history} onClose={() => setSheet(null)} onShow={(m, title) => { close(); setSpot(null); setPast({ marks: m, title }); setSheet(null); }} />}
      {guide !== null && <GuideSheet me={me} learning={learning} onLearn={setLesson} chapter={guide} onClose={() => setGuide(null)} />}
      {sitting.away !== null && guide === null && play.table && play.table.stop.type !== 'over' && <Welcome me={play.table.me} g={play.table.g} away={sitting.away} onGuide={() => { sitting.welcomed(); setGuide(''); }} onLearn={setLesson} onClose={sitting.welcomed} />}
      {lesson !== null && <LessonSheet me={me} at={lesson} learning={learning} onGo={setLesson} onClose={() => setLesson(null)} />}
      {sheet === 'menu' && <MenuSheet play={play} settings={{ theme, flip, text, awake, sitting }} screen={screen} onClose={() => setSheet(null)} onNew={() => { close(); play.end(); game.restart(); setSheet(null); }} />}
    </div>
  );
}

/** There is no way forward again after an undo, and the real board has to follow. So first say what goes. */
function UndoSheet({ play, onClose }: { play: Play; onClose: () => void }) {
  const t = play.table!, step = t.lastStep(), they = t.them === 1 ? 'The Shadow' : 'The Free Peoples';
  if (!step) return null;
  return (
    <Sheet title="Undo your last step?" onClose={onClose}>
      <div className="undoing">
        <p><b>{step.mine}</b></p>
        {step.lines.map((l) => <p key={l}>{l}</p>)}
        {step.since.length > 0 && <p>{they} acted after that, and this goes back too: <b>{step.since.join(', ')}</b>.</p>}
        <p className="hint">You cannot redo it. If your board has to change, the app shows what to put back.</p>
      </div>
      <div className="sure">
        <button type="button" className="btn" onClick={onClose}>Keep it</button>
        <button type="button" className="btn danger" onClick={() => { onClose(); play.undo(); }}>Take it back</button>
      </div>
    </Sheet>
  );
}

const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function FindSheet({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const hits = REGION_IDS.filter((id) => plain(region(id).name).includes(plain(q.trim()))).sort((a, b) => region(a).name.localeCompare(region(b).name));
  return (
    <Sheet title="Find a region" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (hits[0]) onPick(hits[0]); }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Region name" aria-label="Region name" autoFocus />
      </form>
      <ul className="found">
        {hits.map((id) => {
          const r = REGIONS[id]!;
          return <li key={id}><button type="button" onClick={() => onPick(id)}>{r.name}{r.nation && <small>{NATION_NAME[r.nation]}</small>}</button></li>;
        })}
      </ul>
      {hits.length === 0 && <p className="hint">No region has that name.</p>}
    </Sheet>
  );
}

/** Full screen and the Home Screen, whichever this device can do. */
function ScreenMenu({ screen }: { screen: Screen }) {
  const { canFull, full, flipFull, installed, canInstall, install, apple } = screen;
  if (installed && !canFull) return null;
  return (
    <section className="screen-menu" data-testid="screen-menu">
      <h3>Screen</h3>
      {canFull && <button type="button" className="btn with-icon" onClick={flipFull}><Icon name={full ? 'unfull' : 'full'} />{full ? 'Leave full screen' : 'Full screen'}</button>}
      {!installed && canInstall && <button type="button" className="btn with-icon" onClick={() => void install()}><Icon name="addbox" />Install this app</button>}
      {!installed && apple && (
        <>
          <p><b>Put it on your Home Screen.</b> It then opens like an app, without Safari's bars, and works offline.</p>
          <ol className="install-steps">
            <li><Icon name="share" size={24} /><span>In Safari, tap <b>Share</b>.</span></li>
            <li><Icon name="addbox" size={24} /><span>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</span></li>
          </ol>
          <p className="hint">Do this before you start a game: the Home Screen app keeps its own saved game and does not see the one in Safari.</p>
        </>
      )}
      {!installed && !apple && !canInstall && <p className="hint">You can also install it from your browser's own menu: look for “Install” or “Add to Home screen”.</p>}
    </section>
  );
}

interface Settings { theme: Theme; flip: () => void; text: ReturnType<typeof useTextSize>; awake: ReturnType<typeof useKeepAwake>; sitting: Sitting }
/** A setting that is on or off. */
const Switch = ({ on, label, note, onFlip }: { on: boolean; label: string; note?: string | undefined; onFlip: () => void }) => (
  <button type="button" className="switch" role="switch" aria-checked={on} onClick={onFlip}><span>{label}{note && <small>{note}</small>}</span><i aria-hidden /></button>
);
function SettingsMenu({ settings: { theme, flip, text, awake, sitting } }: { settings: Settings }) {
  return (
    <section className="settings" data-testid="settings">
      <h3>Settings</h3>
      <span id="text-size">Text size</span>
      <div className="seg" role="group" aria-labelledby="text-size">
        {TEXT_SIZES.map((t) => <button key={t.id} type="button" aria-pressed={text.size === t.id} style={{ fontSize: `${t.scale}em` }} onClick={() => text.setSize(t.id)}>{t.label}</button>)}
      </div>
      {canStayAwake() && <Switch on={awake.on} label="Keep the screen awake" note={awake.on && !awake.held ? 'Tap anywhere to start it' : 'While the app is open'} onFlip={() => awake.setOn(!awake.on)} />}
      <Switch on={theme === 'dark'} label="Night colours" onFlip={flip} />
      <Switch on={sitting.reminders} label="Reminders" note="Short rules at each step" onFlip={() => sitting.setReminders(!sitting.reminders)} />
      <Switch on={sitting.asks} label="Ask which cards I draw" note="For better suggestions" onFlip={() => sitting.setAsks(!sitting.asks)} />
    </section>
  );
}

function MenuSheet({ play, settings, screen, onClose, onNew }: { play: Play; settings: Settings; screen: Screen; onClose: () => void; onNew: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Sheet title="Menu" onClose={onClose}>
      <h3>Game</h3>
      {sure ? (
        <div className="sure">
          <p>Start again from an empty board? This game will be lost.</p>
          <button type="button" className="btn" onClick={() => setSure(false)}>Keep this game</button>
          <button type="button" className="btn danger" onClick={onNew}>Start a new game</button>
        </div>
      ) : (
        <button type="button" className="btn" onClick={() => setSure(true)}>New game</button>
      )}
      <Saves play={play} onLoaded={onClose} />
      <SettingsMenu settings={settings} />
      <ScreenMenu screen={screen} />
      <h3>Map key</h3>
      <ul className="key">
        <li><svg viewBox="0 0 44 14" width="44" height="14"><path className="k-open" d="M2 9 14 5l14 5 14-5" /></svg>Border you can cross</li>
        <li><svg viewBox="0 0 44 14" width="44" height="14"><path className="k-river-b" d="M2 9 14 5l14 5 14-5" /><path className="k-river" d="M2 9 14 5l14 5 14-5" /></svg>River: you can cross it too</li>
        <li><svg viewBox="0 0 44 14" width="44" height="14"><path className="k-ridge" d="M2 10 14 6l14 5 14-5" /></svg>Mountains: no way across</li>
        <li><svg viewBox="-22 -14 44 28" width="44" height="28"><g className="army free"><path className="plate" d="M-9.5-10.5H9.5V1C9.5 7 5 10.5 0 12.5-5 10.5-9.5 7-9.5 1Z" /><text className="army-n" y="4.5">3</text><circle className="army-led" cx="9.5" cy="-10.5" r="3.3" /></g></svg>Army: its number of units. A gold dot means a Leader or Nazgûl.</li>
        <li><svg viewBox="-22 -22 44 38" width="44" height="38"><path className="banner shadow" d="M-8 10V-14H8L4-8 8-2H-8Z" /></svg>Settlement held by the enemy</li>
        <li><svg viewBox="-22 -12 44 24" width="44" height="24"><g className="person free" transform="translate(-9 0)"><circle r="7" /><text y="3.4">St</text></g><g className="person shadow" transform="translate(9 0)"><circle r="7" /><text y="3.4">WK</text></g></svg>Companions and Minions, by their initials</li>
        <li className="key-homes"><SettlementIcon kind="stronghold" />Stronghold<SettlementIcon kind="city" />City<SettlementIcon kind="town" />Town</li>
      </ul>
      <h3>About</h3>
      <p className="hint">Unofficial fan-made companion, not affiliated with or endorsed by Ares Games or Middle-earth Enterprises. You need your own copy of the board game.</p>
      <p className="hint">© 2026 Ian Dela Cruz. All rights reserved. Version {__APP_VERSION__}</p>
      <Expansions />
      <details className="legal">
        <summary>Copyright, credits and privacy</summary>
        <p className="hint">The copyright covers this app's code, its own text and design, and its drawn map. You are free to play the app. Copying, changing, sharing or selling it needs written permission.</p>
        <p className="hint">War of the Ring, Middle-earth and The Lord of the Rings, and their characters, names and places, belong to their respective owners. This app claims no rights to them.</p>
        <p className="hint">Built with React (MIT). Font: IM Fell English by Igino Marini (SIL Open Font License 1.1). Each keeps its own license.</p>
        <p className="hint">Privacy: your games and settings stay on this device.{__COUNTED__ && ' The live app counts visits with Cloudflare Web Analytics, which uses no cookies. It sees the page, the site you came from, your country, browser and device type, and how fast the page loads.'}</p>
      </details>
    </Sheet>
  );
}
