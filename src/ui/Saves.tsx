// Keeping more than one game: named saves on this device, and files to move a game to another one.

import { useState } from 'react';
import { openSave, trimmed, type Save, type Table } from '../engine/game/table';
import { Icon } from './icons';
import type { Play } from './usePlay';

interface Kept { name: string; when: number; turn: number; save: Save }
const KEY = 'wotr.saves.v1';
function read(): Kept[] {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(l) ? (l as Kept[]).filter((x) => x && typeof x.name === 'string' && typeof x.when === 'number' && x.save) : [];
  } catch { return []; }
}

export function exportGame(t: Table): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(trimmed(t))], { type: 'application/json' })), a = document.createElement('a');
  a.href = url; a.download = `war-of-the-ring-turn-${t.g.turn}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Saves({ play, onLoaded }: { play: Play; onLoaded: () => void }) {
  const [list, setList] = useState(read), [name, setName] = useState(''), [said, setSaid] = useState<string | null>(null), [asking, setAsking] = useState<Kept | null>(null);
  const t = play.table;
  const store = (l: Kept[], ok: string) => {
    try { localStorage.setItem(KEY, JSON.stringify(l)); setList(l); setSaid(ok); } catch { setSaid('There is no room left on this device. Delete a saved game first.'); }
  };
  const load = (x: unknown) => {
    const next = openSave(x);
    if (!next) return setSaid('That is not a War of the Ring game this version can open.');
    play.adopt(next); onLoaded();
  };
  return (
    <section className="saves" data-testid="saves">
      <h3>Saved games</h3>
      <p className="hint">Your current game is always saved by itself. Keep a copy here to come back to a moment.</p>
      {t && (
        <form onSubmit={(e) => { e.preventDefault(); const n = name.trim() || `Turn ${t.g.turn}`; store([{ name: n, when: Date.now(), turn: t.g.turn, save: trimmed(t) }, ...list.filter((x) => x.name !== n)], `Saved “${n}”.`); setName(''); }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Turn ${t.g.turn}`} aria-label="Name for this save" maxLength={40} />
          <button type="submit" className="btn">Save a copy</button>
        </form>
      )}
      <ul>
        {list.map((x) => (
          <li key={x.name}>
            <span><b>{x.name}</b><small>Turn {x.turn}, {new Date(x.when).toLocaleDateString()}</small></span>
            <button type="button" className="btn" onClick={() => (t ? setAsking(x) : load(x.save))}>Open</button>
            <button type="button" className="icon-btn" aria-label={`Delete ${x.name}`} onClick={() => store(list.filter((y) => y !== x), `Deleted “${x.name}”.`)}><Icon name="close" size={18} /></button>
          </li>
        ))}
      </ul>
      {asking && (
        <div className="sure">
          <p>Open “{asking.name}”? It takes the place of your current game. Save a copy of that first if you want to keep it.</p>
          <button type="button" className="btn" onClick={() => setAsking(null)}>Keep playing</button>
          <button type="button" className="btn danger" onClick={() => load(asking.save)}>Open it</button>
        </div>
      )}
      <div className="choices">
        {t && <button type="button" className="btn with-icon" onClick={() => exportGame(t)}><Icon name="share" size={18} />Export to a file</button>}
        <label className="btn with-icon file"><Icon name="addbox" size={18} />Import a file
          <input type="file" accept="application/json,.json" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { load(JSON.parse(await f.text())); } catch { setSaid('That file could not be read.'); } }} />
        </label>
      </div>
      {said && <p className="hint" role="status">{said}</p>}
    </section>
  );
}
