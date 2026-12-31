// Find one of your real cards by name.

import { useState } from 'react';
import type { Side } from '../engine/game/board';
import { CARDS, COMBAT, pileOf } from '../engine/game/cardlist';

const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase();

export function CardPicker({ side, cards, combat = false, chosen, onPick }: { side: Side; cards: readonly number[]; combat?: boolean; chosen: number | null; onPick: (c: number) => void }) {
  const [q, setQ] = useState('');
  const text = (c: number) => { const k = CARDS[side][c]!; return combat ? { main: k.combat, sub: k.name, does: COMBAT[k.combat].does } : { main: k.name, sub: pileOf(c) === 0 ? 'Character' : k.type === 'army' ? 'Strategy, Army' : 'Strategy, Muster', does: k.does }; };
  const hits = cards.filter((c) => { const t = text(c); return plain(`${t.main} ${t.sub}`).includes(plain(q.trim())); }).sort((a, b) => text(a).main.localeCompare(text(b).main));
  return (
    <div className="cards">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={combat ? 'Card or Combat title' : 'Card name'} aria-label="Search your cards" />
      <ul>
        {hits.map((c) => {
          const t = text(c);
          return <li key={c}><button type="button" aria-pressed={chosen === c} onClick={() => onPick(c)}><b>{t.main}</b><small>{t.sub}</small><span>{t.does}</span></button></li>;
        })}
      </ul>
      {hits.length === 0 && <p className="hint">{cards.length ? 'No card has that name.' : 'None of your cards could be played here.'}</p>}
    </div>
  );
}
