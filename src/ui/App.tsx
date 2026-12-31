import { useCallback, useEffect, useState } from 'react';
import { FREE_NATIONS, NATION_NAME, REGIONS, REGION_IDS, SHADOW_NATIONS, region, type Nation } from '../engine/regions';
import { units } from '../engine/setup';
import type { GameState } from '../engine/state';
import { BoardMap, type Marks } from './BoardMap';
import { Icon, NationIcon, SettlementIcon } from './icons';
import { RegionCard } from './RegionCard';
import { SetupFlow, placeByTap } from './SetupFlow';
import { Sheet } from './Sheet';
import { useGame } from './useGame';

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
  const { theme, flip } = useTheme();
  const [marks, setMarks] = useState<Marks | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [found, setFound] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'menu' | 'find' | null>(null);
  const [folded, setFolded] = useState(false);

  const select = (id: string | null) => {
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
        <button type="button" className="icon-btn" onClick={game.undo} disabled={!game.canUndo} aria-label="Undo"><Icon name="undo" /></button>
        <button type="button" className="icon-btn" onClick={flip} aria-label={theme === 'dark' ? 'Day colours' : 'Night colours'}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
        <button type="button" className="icon-btn" onClick={() => setSheet('menu')} aria-label="Menu"><Icon name="menu" /></button>
      </header>
      <BoardMap state={s} marks={shown} selected={selected} onSelect={select} />
      <aside className="panel" aria-label="Current step">
        <button type="button" className="fold" onClick={() => setFolded(!folded)} aria-expanded={!folded} aria-label={folded ? 'Show the current step' : 'Make room for the map'}>
          <Icon name={folded ? 'up' : 'down'} size={18} />{folded && (s.stage === 'setup' ? 'Back to setup' : 'Show the armies')}
        </button>
        {s.stage === 'setup' ? <SetupFlow game={game} onMarks={setMarks} /> : <Ready s={s} />}
      </aside>
      {selected && <RegionCard id={selected} state={s} onClose={close} onGo={goTo} />}
      {sheet === 'find' && <FindSheet onClose={() => setSheet(null)} onPick={goTo} />}
      {sheet === 'menu' && <MenuSheet onClose={() => setSheet(null)} onNew={() => { close(); game.restart(); setSheet(null); }} />}
    </div>
  );
}

/** Setup is done: both sides at a glance. */
function Ready({ s }: { s: GameState }) {
  const onBoard = (n: Nation) => Object.values(s.armies).reduce((t, a) => t + (a[n] ? units(a[n]) : 0), 0);
  const table = (title: string, ns: readonly Nation[]) => (
    <table>
      <thead><tr><th scope="col">{title}</th><th scope="col">On the board</th><th scope="col">To come</th></tr></thead>
      <tbody>
        {ns.map((n) => (
          <tr key={n}><th scope="row"><NationIcon nation={n} size={18} />{NATION_NAME[n]}</th><td>{onBoard(n)}</td><td>{units(s.reserve[n])}</td></tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="panel-body" data-testid="ready">
      <p className="kicker">Setup finished</p>
      <h1>The board is set</h1>
      <p>Every army on your table is now on the map. Tap a region to see what stands there and which borders are open.</p>
      {table('Free Peoples', FREE_NATIONS)}
      {table('Shadow', SHADOW_NATIONS)}
      <p className="hint">Numbers count army units. The Shadow's turns are not in the app yet: they are the next part to be built.</p>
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

function MenuSheet({ onClose, onNew }: { onClose: () => void; onNew: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Sheet title="Menu" onClose={onClose}>
      <h3>Map key</h3>
      <ul className="key">
        <li><svg viewBox="0 0 44 14" width="44" height="14"><path className="k-open" d="M2 9 14 5l14 5 14-5" /></svg>Border you can cross</li>
        <li><svg viewBox="0 0 44 14" width="44" height="14"><path className="k-river-b" d="M2 9 14 5l14 5 14-5" /><path className="k-river" d="M2 9 14 5l14 5 14-5" /></svg>River: you can cross it too</li>
        <li><svg viewBox="0 0 44 14" width="44" height="14"><path className="k-ridge" d="M2 10 14 6l14 5 14-5" /></svg>Mountains: no way across</li>
        <li><svg viewBox="-22 -14 44 28" width="44" height="28"><g className="army free"><path className="plate" d="M-9.5-10.5H9.5V1C9.5 7 5 10.5 0 12.5-5 10.5-9.5 7-9.5 1Z" /><text className="army-n" y="4.5">3</text><circle className="army-led" cx="9.5" cy="-10.5" r="3.3" /></g></svg>Army: its number of units. A gold dot means a Leader or Nazgûl.</li>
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
      <h3>Credits</h3>
      <p className="hint">The Shadow's turns, still to be built, will follow <a href="https://boardgamegeek.com/filepage/141333/queller-bot-solo-play" target="_blank" rel="noreferrer">Queller Bot</a> by Quitch (<a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer">CC BY-NC 4.0</a>).</p>
      <p className="hint">Version {__APP_VERSION__}. An unofficial fan-made helper, not affiliated with Ares Games or Middle-earth Enterprises. You need the board game to play.</p>
    </Sheet>
  );
}
