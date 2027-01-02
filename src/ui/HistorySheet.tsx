// The history of the game: every action of both sides, turn by turn. Tap one for its dice, cards and changes.

import { useEffect, useRef, useState } from 'react';
import { FP, SH, type Side } from '../engine/game/board';
import { idOf } from '../engine/game/describe';
import type { Story } from '../engine/game/table';
import { region } from '../engine/regions';
import type { Marks } from './BoardMap';
import { Icon } from './icons';
import { Board, HowItWent, NewsList, Result } from './PlayFlow';
import { Sheet } from './Sheet';

const sideOf = (s: Story) => (s.side === FP ? 'free' : s.side === SH ? 'shadow' : 'plain');
const names = (me: Side) => ({ free: me === FP ? 'You' : 'The Free Peoples', shadow: me === SH ? 'You' : 'The Shadow', plain: '' });

export function HistorySheet({ me, history, onClose, onShow }: { me: Side; history: Story[]; onClose: () => void; onShow: (m: Marks, title: string) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [only, setOnly] = useState<'all' | 'free' | 'shadow'>('all');
  const WHO = names(me);
  const turns = [...new Set(history.map((s) => s.turn))].reverse();
  const story = open === null ? null : history[open]!;
  const places = (story?.changes ?? []).flatMap((c) => (c.c === 'region' ? [c.region] : c.c === 'move' ? [c.from, c.to] : []));
  // Coming back from the details, the list is where it was.
  const at = useRef(0), list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open === null) list.current?.closest('.sheet-in')?.scrollTo({ top: at.current }); else list.current?.closest('.sheet-in')?.scrollTo({ top: 0 }); }, [open]);

  return (
    <Sheet title="History" page={String(open)} onClose={onClose}>
      <div ref={list} className="history" data-testid="history">
        {story ? (
          <article className="story" data-testid="story">
            <button type="button" className="link back" onClick={() => setOpen(null)}><Icon name="back" size={18} />All events</button>
            <p className="kicker">Turn {story.turn}{WHO[sideOf(story)] && `. ${WHO[sideOf(story)]}`}</p>
            <h2 className={sideOf(story)}>{story.title}</h2>
            {story.lines.map((l) => <p key={l}>{l}</p>)}
            {story.side !== -1 && <Result side={story.side} result={story.result} why={story.why} />}
            {story.side === -1 && <NewsList list={story.items} />}
            <Board list={story.changes} title="What changed" spot={null} onSpot={(r) => onShow({ regions: [idOf(r)], ...(story.side !== -1 && { side: story.side === FP ? 'free' as const : 'shadow' as const }), focus: [idOf(r), ...region(idOf(r)).adjacent], key: `story-${open}-${r}` }, `Turn ${story.turn}: ${region(idOf(r)).name}`)} />
            {story.side !== -1 && <HowItWent list={story.items} />}
            {(story.regions.length > 0 || places.length > 0) && (
              <button type="button" className="btn with-icon" onClick={() => onShow({
                regions: story.arrows.length ? story.regions.map(idOf) : [...new Set([...story.regions, ...places])].map(idOf),
                side: story.side === FP ? 'free' : 'shadow', arrows: story.arrows.map(([a, b]) => [idOf(a), idOf(b)]), key: `story-${open}`,
              }, `Turn ${story.turn}: ${story.title}`)}><Icon name="search" />Show it on the map</button>
            )}
            <div className="pager">
              <button type="button" className="btn" disabled={open === 0} onClick={() => setOpen(open! - 1)}>Earlier</button>
              <button type="button" className="btn" disabled={open === history.length - 1} onClick={() => setOpen(open! + 1)}>Later</button>
            </div>
          </article>
        ) : (
          <>
            <div className="seg" role="group" aria-label="Whose actions">
              {([['all', 'All'], ...(me === FP ? [['free', 'Yours'], ['shadow', 'The Shadow']] : [['shadow', 'Yours'], ['free', 'Free Peoples']])] as ['all' | 'free' | 'shadow', string][]).map(([k, l]) => <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(k)}>{l}</button>)}
            </div>
            {turns.map((n) => {
              const rows = history.flatMap((s, i) => (s.turn === n && (only === 'all' || sideOf(s) === only) ? [{ s, i }] : [])).reverse();
              return rows.length > 0 && (
                <section key={n}>
                  <h3>Turn {n}</h3>
                  <ul>
                    {rows.map(({ s, i }) => (
                      <li key={i}><button type="button" className={sideOf(s)} onClick={() => { at.current = list.current?.closest('.sheet-in')?.scrollTop ?? 0; setOpen(i); }}>
                        <span><b>{s.title}</b>{s.lines[0] && <small>{s.lines[0]}{s.lines.length > 1 && ' …'}</small>}</span><Icon name="next" size={18} />
                      </button></li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {history.length === 0 && <p className="hint">Nothing has happened yet.</p>}
          </>
        )}
      </div>
    </Sheet>
  );
}
