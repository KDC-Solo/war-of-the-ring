// Find one of your real cards by name.

import { useState } from 'react';
import type { Side } from '../engine/game/board';
import { CARDS, COMBAT, pileOf } from '../engine/game/cardlist';
import { Icon } from './icons';

const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase();
/** A card that cannot be played now, and why. */
export interface Barred { card: number; why: string }
/** More than this many, and the cards that cannot be played are folded away. */
const FEW = 6;

/** `mine`: cards the app was told about, listed first. */
export function CardPicker({ side, cards, combat = false, chosen, onPick, mine = [], barred = [] }: { side: Side; cards: readonly number[]; combat?: boolean; chosen: number | null; onPick: (c: number) => void; mine?: readonly number[]; barred?: readonly Barred[] }) {
  const [q, setQ] = useState('');
  const text = (c: number) => { const k = CARDS[side][c]!; return combat ? { main: k.combat as string, sub: k.name, does: COMBAT[k.combat].does } : { main: k.name, sub: pileOf(c) === 0 ? 'Character' : k.type === 'army' ? 'Strategy, Army' : 'Strategy, Muster', does: k.does }; };
  const fits = (c: number) => { const t = text(c); return plain(`${t.main} ${t.sub}`).includes(plain(q.trim())); };
  const order = (a: number, b: number) => Number(mine.includes(b)) - Number(mine.includes(a)) || text(a).main.localeCompare(text(b).main);
  const hits = cards.filter(fits).sort(order), not = barred.filter((x) => fits(x.card)).sort((a, b) => order(a.card, b.card));
  const own = hits.filter((c) => mine.includes(c)), others = hits.filter((c) => !mine.includes(c));
  const list = (l: number[]) => (
    <ul>
      {l.map((c) => {
        const t = text(c);
        return <li key={c}><button type="button" aria-pressed={chosen === c} onClick={() => onPick(c)}><b>{t.main}</b><small>{t.sub}</small><span>{t.does}</span></button></li>;
      })}
    </ul>
  );
  const no = (
    <ul className="no-go">
      {not.map(({ card, why }) => { const t = text(card); return <li key={card}><b>{t.main}</b><small>{t.sub}</small><span>{t.does}</span><em><Icon name="close" size={16} />{why}</em></li>; })}
    </ul>
  );
  return (
    <div className="cards">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={combat ? 'Card or Combat title' : 'Card name'} aria-label="Search your cards" />
      {own.length > 0 && others.length > 0 && <h2>Your cards</h2>}
      {list(own)}
      {own.length > 0 && others.length > 0 && <h2>Cards the app does not know you hold</h2>}
      {list(others)}
      {hits.length === 0 && not.length === 0 && <p className="hint">No card has that name.</p>}
      {hits.length === 0 && not.length > 0 && !q && <p className="hint">None of your cards can be played now.</p>}
      {not.length > 0 && (q.trim() || barred.length <= FEW ? <><h2>Not now, and why</h2>{no}</> : <details className="legal"><summary>Cannot be played now: see why ({not.length})</summary>{no}</details>)}
    </div>
  );
}
