// Your own hand, as far as you tell the app about it: for better suggestions, and to see what can be played and why not.

import { usedAs } from '../engine/game/actions';
import { CARDS, COMBAT, pileOf } from '../engine/game/cardlist';
import { cardProblem } from '../engine/game/cards';
import { HAND } from '../engine/game/hand';
import { FACE_NAME } from '../engine/game/describe';
import type { Face } from '../engine/game/state';
import type { Table } from '../engine/game/table';
import { sideName } from './boardView';
import { CardPicker } from './CardPicker';
import { DieFace } from './dice';
import { Icon } from './icons';
import { Sheet } from './Sheet';

const DECKS = ['Character', 'Strategy'] as const;
export const cardsText = (k: number) => `${k} ${k === 1 ? 'card' : 'cards'}`;
/** Which dice play a card: "an Event, Character or Will of the West". */
export const diceText = (me: 0 | 1, card: number): string => {
  const type = CARDS[me][card]!.type, l = ['Event', FACE_NAME[type], ...(type === 'character' ? [] : ['Muster/Army']), ...(me === 0 ? ['Will of the West'] : [])];
  return `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`;
};

function Status({ t, card }: { t: Table; card: number }) {
  const { g, me } = t, why = cardProblem(g, me, card), now = t.stop.type === 'pick' && t.stop.q.why === 'action';
  const dice = [...new Set(g.dice[me])].filter((d: Face) => usedAs(g, me, d, { a: 'card', card }));
  if (why) return <em><Icon name="close" size={16} />Not now. {why}</em>;
  if (now && dice.length) return <strong><Icon name="check" size={16} />You can play it now with {dice.map((d) => <DieFace key={d} face={d} side={sideName(me)} size={26} />)}</strong>;
  return <em className="wait">{now ? <><Icon name="close" size={16} />You have no die for it.</> : 'Ready to play on your turn.'} It needs an {diceText(me, card)} die.</em>;
}

/** What is open: the list, or choosing a card of one deck. */
export type Page = 'list' | 0 | 1;
export function MyCards({ t, page, onPage, onTell, onCount, onClose }: { onCount: (p: 0 | 1, by: 1 | -1) => void; t: Table; page: Page; onPage: (p: Page) => void; onTell: (cards: number[]) => void; onClose: () => void }) {
  const { me, known, unknown } = t, held = t.g.hands[me];
  if (page !== 'list') {
    const cards = t.possible().filter((c) => pileOf(c) === page && !known.includes(c));
    return (
      <Sheet title={`Which ${DECKS[page]} card?`} page={`pick-${page}-${known.length}`} onClose={onClose}>
        <CardPicker key={known.length} side={me} cards={cards} chosen={null} onPick={(c) => { onTell([...known, c]); if (unknown[page] <= 1) onPage(unknown[page === 0 ? 1 : 0] > 0 ? (page === 0 ? 1 : 0) : 'list'); }} />
        <button type="button" className="btn" onClick={() => onPage('list')}>See my cards</button>
      </Sheet>
    );
  }
  return (
    <Sheet title="My cards" page="list" onClose={onClose}>
      <p className="hint">Tell the app what you hold, and it can suggest when to play it. {me === 0 ? 'The Shadow does' : 'The Free Peoples do'} not use this. Is a number below different from your real hand? Put it right with − and +.{held.length >= HAND && ' Six is the most you can hold, so start with −.'}</p>
      {([0, 1] as const).map((p) => {
        const n = held.filter((c) => pileOf(c) === p).length;
        return (
          <section key={p} className="my-deck" aria-label={`${DECKS[p]} cards`}>
            <h3>{DECKS[p]}: {cardsText(n)}
              <span className="count">{([-1, 1] as const).map((by) => <button key={by} type="button" className="icon-btn" disabled={!t.canRecount(p, by)} aria-label={`I hold one ${DECKS[p]} card ${by < 0 ? 'less' : 'more'}`} onClick={() => onCount(p, by)}><Icon name={by < 0 ? 'minus' : 'plus'} /></button>)}</span>
            </h3>
            <ul className="my-cards">
              {known.filter((c) => pileOf(c) === p).map((c) => {
                const k = CARDS[me][c]!;
                return (
                  <li key={c}>
                    <b>{k.name}</b><button type="button" className="link" aria-label={`Remove ${k.name}`} onClick={() => onTell(known.filter((x) => x !== c))}>Remove</button>
                    <span>{k.does}</span>
                    <Status t={t} card={c} />
                    <small>In battle: <b>{k.combat}</b>. {COMBAT[k.combat].does}</small>
                  </li>
                );
              })}
            </ul>
            {unknown[p] > 0 && <button type="button" className="btn" onClick={() => onPage(p)}>{unknown[p] === n ? `Choose ${n === 1 ? 'it' : 'them'}` : `Choose ${unknown[p]} more`}</button>}
          </section>
        );
      })}
    </Sheet>
  );
}

/** After a draw: which cards were they? It never has to be answered. */
export function AskCards({ t, onOpen, onSkip }: { t: Table; onOpen: (p: Page) => void; onSkip: () => void }) {
  const [a, b] = t.unasked, n = a + b;
  if (!n || t.stop.type === 'over') return null;
  return (
    <section className="ask-cards" data-testid="ask-cards" aria-label="Your new cards">
      <p><b>{n === 1 ? `Which ${DECKS[a ? 0 : 1]} card did you draw?` : t.known.length ? `Which ${n} cards did you draw?` : `Which ${n} cards do you hold?`}</b></p>
      <p className="hint">Tell the app for better suggestions. You do not have to.</p>
      <div className="ask-do"><button type="button" className="btn" onClick={() => onOpen(a ? 0 : 1)}>{n === 1 ? 'Choose the card' : 'Choose the cards'}</button><button type="button" className="btn" onClick={onSkip}>Skip</button></div>
    </section>
  );
}

/** Opens the list from any step. */
export const CardsButton = ({ t, onOpen }: { t: Table; onOpen: () => void }) => (
  <button type="button" className="btn with-icon hint-btn" onClick={onOpen}><Icon name="cards" />My cards ({t.g.hands[t.me].length})</button>
);
