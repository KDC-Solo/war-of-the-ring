// Learn the game: the list of lessons, and one page at a time with Back and Next. The place and the pages seen are kept.

import { useEffect, useRef } from 'react';
import type { Side } from '../engine/game/board';
import { Icon } from './icons';
import { lessons, pagesOf, type Page } from './lessonPages';
import { Sheet } from './Sheet';
import type { Learning } from './settings';

/** The page on its own, as the guide shows it too. */
export const Picture = ({ page }: { page: Page }) => <div className="lp">{page.picture}</div>;

export function LessonList({ me, learning, onOpen }: { me: Side; learning: Learning; onOpen: (page: string) => void }) {
  return (
    <ul className="lesson-list">
      {lessons(me).map((l) => {
        const left = l.pages.filter((p) => !learning.seen.includes(p.id)), done = left.length === 0;
        return (
          <li key={l.id}><button type="button" onClick={() => onOpen((done ? l.pages[0]! : left[0]!).id)}>
            <span><b>{l.title}</b><small>{l.about}</small></span>
            <em aria-label={done ? 'Read' : `${l.pages.length - left.length} of ${l.pages.length} read`}>{done ? <Icon name="check" size={18} /> : `${l.pages.length - left.length}/${l.pages.length}`}</em>
          </button></li>
        );
      })}
    </ul>
  );
}

/** `at` is the page shown, or '' for the list. */
export function LessonSheet({ me, at, learning, onGo, onClose }: { me: Side; at: string; learning: Learning; onGo: (page: string) => void; onClose: () => void }) {
  const all = pagesOf(me), i = all.findIndex((p) => p.id === at), page = all[i], body = useRef<HTMLDivElement>(null);
  const lesson = page && lessons(me).find((l) => l.pages.some((p) => p.id === page.id))!;
  const k = page ? lesson!.pages.findIndex((p) => p.id === page.id) : 0;
  // The sample turn ends the course; the refresher stands on its own.
  const before = page && (lesson!.id === 'quick' && k === 0 ? undefined : all[i - 1]), last = !!page && (page.id === 'first' || i === all.length - 1), after = last ? undefined : all[i + 1];
  const { saw } = learning;
  useEffect(() => { body.current?.scrollTo({ top: 0 }); if (page) saw(page.id); }, [at]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' && after) onGo(after.id); if (e.key === 'ArrowLeft' && before) onGo(before.id); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [at]);
  const main = all.filter((p) => p.id !== 'quick' && p.id !== 'miss'), todo = main.find((p) => !learning.seen.includes(p.id)), begun = main.some((p) => learning.seen.includes(p.id));
  return (
    <Sheet title={lesson ? lesson.title : 'Learn the game'} className="lesson" onClose={onClose}>
      <div key={at} className="lesson-body" ref={body} data-testid="lesson">
        {page ? (
          <>
            <div className="lesson-bar"><button type="button" className="link" onClick={() => onGo('')}>All lessons</button><span className="lesson-dots" role="img" aria-label={`Page ${k + 1} of ${lesson!.pages.length}`}>{lesson!.pages.map((p, n) => <i key={p.id} className={n === k ? 'now' : n < k ? 'before' : ''} />)}</span></div>
            <h3>{page.title}</h3>
            <Picture page={page} />
            {page.points.length > 0 && <ul className="points">{page.points.map((p, n) => <li key={n}>{p}</li>)}</ul>}
            {page.book && <p className="hint">Rulebook p. {page.book}</p>}
          </>
        ) : (
          <>
            <p>{me === 0 ? 'For playing the Free Peoples.' : 'For playing the Shadow.'} Pictures and a few lines each. Stop whenever you like: the app remembers where you were.</p>
            <LessonList me={me} learning={learning} onOpen={onGo} />
            <p className="hint">An unofficial guide in our own words. The rulebook always decides.</p>
          </>
        )}
      </div>
      <footer className="lesson-foot">
        {page ? (
          <>
            {before && <button type="button" className="btn" onClick={() => onGo(before.id)}>Back</button>}
            <button type="button" className="btn primary" onClick={() => (after ? onGo(after.id) : onClose())}>{!after ? 'Done' : k === lesson!.pages.length - 1 ? `Next: ${lessons(me).find((l) => l.pages.includes(after) || l.pages.some((p) => p.id === after.id))!.title}` : 'Next'}</button>
          </>
        ) : <button type="button" className="btn primary" onClick={() => onGo((todo ?? main[0]!).id)}>{todo ? (begun ? 'Go on learning' : 'Start') : 'Start again'}</button>}
      </footer>
    </Sheet>
  );
}
