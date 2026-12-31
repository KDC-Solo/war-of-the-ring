// The How to play guide, the short reminder at each step, and the welcome after a break.

import { useEffect, useState } from 'react';
import { FP, SH, regionName } from '../engine/game/board';
import { victoryPoints, type Game } from '../engine/game/state';
import { CHAPTERS } from './guide';
import { Icon } from './icons';
import { sinceText, type Sitting } from './settings';
import { Sheet } from './Sheet';

const Mark = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={d} /></svg>;
const Points = ({ list }: { list: { text: string; page?: number }[] }) => <ul className="points">{list.map((p) => <li key={p.text}>{p.text}{p.page && <small> p. {p.page}</small>}</li>)}</ul>;

export function GuideSheet({ chapter, onClose }: { chapter: string; onClose: () => void }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState(chapter);
  const word = q.trim().toLowerCase(), shown = CHAPTERS.map((c) => ({ ...c, points: word && !c.title.toLowerCase().includes(word) ? c.points.filter((p) => p.text.toLowerCase().includes(word)) : c.points })).filter((c) => c.points.length);
  useEffect(() => { if (chapter) document.getElementById(`ch-${chapter}`)?.scrollIntoView({ block: 'start' }); }, [chapter]);
  return (
    <Sheet title="How to play" onClose={onClose}>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the rules" aria-label="Search the rules" />
      <div className="guide" data-testid="guide">
        {shown.map((c) => {
          const on = !!word || open === c.id;
          return (
            <section key={c.id} id={`ch-${c.id}`}>
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : c.id)}><Mark d={c.icon} /><span>{c.title}</span><Icon name={on ? 'up' : 'down'} size={18} /></button>
              {on && <Points list={c.points} />}
            </section>
          );
        })}
      </div>
      {shown.length === 0 && <p className="hint">Nothing found. The rulebook has the full rules.</p>}
      <p className="hint">A short guide in our own words. The numbers are pages of the rulebook (Second Edition), which always decides.</p>
    </Sheet>
  );
}

/** What to remember at this step: open the first time in an evening, one line after that. */
export function Reminder({ topic, sitting, onGuide }: { topic: string; sitting: Sitting; onGuide: (chapter: string) => void }) {
  const c = CHAPTERS.find((x) => x.id === topic)!;
  const [open, setOpen] = useState(() => !sitting.seen.includes(topic));
  const { saw } = sitting;
  useEffect(() => () => saw(topic), [topic]);
  if (!sitting.reminders) return null;
  return (
    <section className="reminder" data-testid="reminder">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><Mark d={c.icon} /><span>{open ? `Remember: ${c.title}` : c.title}</span><Icon name={open ? 'up' : 'down'} size={18} /></button>
      {open && <><Points list={c.points.slice(0, 3)} /><button type="button" className="link" onClick={() => onGuide(topic)}>More in How to play</button></>}
    </section>
  );
}

export function Welcome({ g, away, onGuide, onClose }: { g: Game; away: number; onGuide: () => void; onClose: () => void }) {
  return (
    <Sheet title="Welcome back" onClose={onClose}>
      <p>You last played {sinceText(away, Date.now())}. It is <b>turn {Math.max(1, g.turn)}</b>, and your game is just as you left it.</p>
      <table className="standing">
        <tbody>
          <tr><th scope="row">You win with</th><td>The Ring destroyed</td><td>{g.mordor >= 0 ? `Mordor, step ${g.mordor} of 5` : `last seen in ${regionName(g.region)}`}</td></tr>
          <tr><th scope="row"></th><td>or 4 points</td><td>{victoryPoints(g, FP)} so far</td></tr>
          <tr><th scope="row">The Shadow wins with</th><td>12 Corruption</td><td>{g.corruption} so far</td></tr>
          <tr><th scope="row"></th><td>or 10 points</td><td>{victoryPoints(g, SH)} so far</td></tr>
        </tbody>
      </table>
      <div className="choices"><button type="button" className="btn primary" onClick={onClose}>Go on playing</button><button type="button" className="btn" onClick={onGuide}>How to play</button></div>
    </Sheet>
  );
}
