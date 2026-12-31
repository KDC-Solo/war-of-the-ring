import { useCallback, useEffect, useMemo, useState } from 'react';
import { NATION_NAME, REGIONS, REGION_IDS, region } from '../engine/regions';
import { BoardMap, type Marks } from './BoardMap';
import { boardView } from './boardView';
import { Icon, SettlementIcon } from './icons';
import { Begin, PlayFlow } from './PlayFlow';
import { RegionCard } from './RegionCard';
import { SetupFlow, placeByTap } from './SetupFlow';
import { Sheet } from './Sheet';
import { useGame } from './useGame';
import { usePlay } from './usePlay';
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
  const [sheet, setSheet] = useState<'menu' | 'find' | null>(null);
  const [folded, setFolded] = useState(false);

  const view = useMemo(() => (play.table ? boardView(play.table.g) : s), [play.table, play.beat, s]);

  const select = (id: string | null) => {
    // While something is being asked, the lit regions are the answers.
    if (id && marks?.pick && !found && marks.regions.includes(id)) { setSelected(null); return marks.pick(id); }
    const placed = id && placeByTap(s, marks, id);
    if (placed) return commit(placed);
    setFound(null);
    setSelected(id === selected ? null : id);
  };
  const goTo = useCallback((id: string) => {
    setSelected(id);
    setFound(id);
    setSheet(null);
  }, []);
  const close = () => { setSelected(null); setFound(null); };

  // Finding a region moves the view there, but leaves the setup marks alone.
  const shown: Marks | null = found ? { ...(marks ?? { regions: [] }), focus: [found, ...region(found).adjacent], key: `find-${found}` } : marks;

  return (
    <div className={`app${folded ? ' folded' : ''}`}>
      <header className="ribbon">
        <span className="brand">War of the Ring <small>Solo</small></span>
        <button type="button" className="icon-btn" onClick={() => setSheet('find')} aria-label="Find a region"><Icon name="search" /></button>
        <button type="button" className="icon-btn" onClick={play.table ? play.undo : game.undo} disabled={play.table ? !play.table.canUndo : !game.canUndo} aria-label="Undo"><Icon name="undo" /></button>
        <button type="button" className="icon-btn" onClick={flip} aria-label={theme === 'dark' ? 'Day colours' : 'Night colours'}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
        {screen.canFull && <button type="button" className="icon-btn wide-only" onClick={screen.flipFull} aria-label={screen.full ? 'Leave full screen' : 'Full screen'}><Icon name={screen.full ? 'unfull' : 'full'} /></button>}
        <button type="button" className="icon-btn" onClick={() => setSheet('menu')} aria-label="Menu"><Icon name="menu" /></button>
      </header>
      {newer && <button type="button" className="newer" onClick={() => location.reload()}>New version ready. <b>Update</b></button>}
      <BoardMap state={view} marks={shown} selected={selected} onSelect={select} />
      <aside className="panel" aria-label="Current step">
        <button type="button" className="fold" onClick={() => setFolded(!folded)} aria-expanded={!folded} aria-label={folded ? 'Show the current step' : 'Make room for the map'}>
          <Icon name={folded ? 'up' : 'down'} size={18} />{folded && (s.stage === 'setup' ? 'Back to setup' : 'Back to the game')}
        </button>
        {s.stage === 'setup' ? <SetupFlow game={game} onMarks={setMarks} /> : play.table ? <PlayFlow play={play} onMarks={setMarks} /> : <Begin onStart={play.start} />}
      </aside>
      {selected && <RegionCard id={selected} state={view} onClose={close} onGo={goTo} />}
      {sheet === 'find' && <FindSheet onClose={() => setSheet(null)} onPick={goTo} />}
      {sheet === 'menu' && <MenuSheet screen={screen} onClose={() => setSheet(null)} onNew={() => { close(); play.end(); game.restart(); setSheet(null); }} />}
    </div>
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

function MenuSheet({ screen, onClose, onNew }: { screen: Screen; onClose: () => void; onNew: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Sheet title="Menu" onClose={onClose}>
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
      <ScreenMenu screen={screen} />
      <h3>About</h3>
      <p className="hint">Unofficial fan-made companion, not affiliated with or endorsed by Ares Games or Middle-earth Enterprises. You need your own copy of the board game.</p>
      <p className="hint">© 2026 Ian Dela Cruz. All rights reserved. Version {__APP_VERSION__}</p>
      <details className="legal">
        <summary>Copyright, credits and privacy</summary>
        <p className="hint">The copyright covers this app's code, its own text and design, and its drawn map. You are free to play the app. Copying, changing, sharing or selling it needs written permission.</p>
        <p className="hint">War of the Ring, Middle-earth and The Lord of the Rings, and their characters, names and places, belong to their respective owners. This app claims no rights to them.</p>
        <p className="hint">Built with React (MIT). Font: IM Fell English by Igino Marini (SIL Open Font License 1.1). Each keeps its own license.</p>
        <p className="hint">Privacy: the app sends nothing about you or your games. They stay on this device.</p>
      </details>
    </Sheet>
  );
}
