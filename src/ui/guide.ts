// How to play, told briefly in our own words. Page numbers are those of the rulebook in the box (Second Edition).

export interface Chapter { id: string; title: string; icon: string; points: { text: string; page?: number }[] }
const FREE: Chapter[] = [
  { id: 'win', title: 'How each side wins', icon: 'M7 4h10v5a5 5 0 0 1-10 0ZM7 6H3.5c0 3 1.5 5 4 5M17 6h3.5c0 3-1.5 5-4 5M12 14v4M8 20.5h8', points: [
    { text: 'You win at once if the Ring-bearers reach the Crack of Doom with less than 12 Corruption.', page: 44 },
    { text: 'You also win if you hold 4 points of the Shadow’s cities and Strongholds when a turn ends.', page: 44 },
    { text: 'The Shadow wins at once when Corruption reaches 12.', page: 44 },
    { text: 'The Shadow also wins with 10 points of your cities and Strongholds when a turn ends. A city is worth 1, a Stronghold 2.', page: 44 },
  ] },
  { id: 'turn', title: 'A turn', icon: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v4.5h-4.5', points: [
    { text: 'Take your dice back and draw one card from each of your two decks. Hold six cards at most.', page: 18 },
    { text: 'You may declare where the Fellowship is, and choose the Guide.', page: 18 },
    { text: 'The Shadow sets dice aside to hunt. Then both sides roll. The Shadow’s Eyes join the Hunt.', page: 19 },
    { text: 'Take turns using one die each. You go first. With fewer dice left than the Shadow, you may pass.', page: 19 },
  ] },
  { id: 'dice', title: 'What each die does', icon: 'M4 4h16v16H4ZM8.5 8.5h.01M15.5 15.5h.01M12 12h.01', points: [
    { text: 'Character (sword): move or hide the Fellowship, send Companions, or move or attack with one army that has a Leader or Companion.', page: 20 },
    { text: 'Army (banner): move two armies, or attack with one.', page: 20 },
    { text: 'Muster (helmet): bring in figures of a nation At War, or move a nation one step towards war.', page: 20 },
    { text: 'Event (palantír): draw a card, or play any card. Other dice can play cards of their own kind.', page: 21 },
    { text: 'Will of the West (rune with three branches): use it as any other die. It also brings Gandalf the White or crowns Aragorn.', page: 21 },
    { text: 'Once a turn you may use an Elven Ring to change a die. The Shadow gets that Ring afterwards.', page: 21 },
  ] },
  { id: 'fellowship', title: 'The Fellowship', icon: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Z', points: [
    { text: 'Each move is one step on the Fellowship Track. The figure on the map moves only when the Fellowship is declared or revealed.', page: 37 },
    { text: 'Declared in one of your cities or Strongholds, it heals 1 Corruption and wakes that nation.', page: 38 },
    { text: 'Once revealed, it must hide before it can move again.', page: 38 },
    { text: 'Companions who leave can lead armies and wake nations. They can never come back.', page: 39 },
  ] },
  { id: 'hunt', title: 'The Hunt', icon: 'M2 12c3-4.7 6.5-7 10-7s7 2.3 10 7c-3 4.7-6.5 7-10 7s-7-2.3-10-7ZM12 6.5c1.8 3.7 1.8 7.3 0 11-1.8-3.7-1.8-7.3 0-11Z', points: [
    { text: 'When the Fellowship moves, the Shadow rolls its Hunt dice. A 6 finds you. Each earlier move that turn makes it 1 easier.', page: 41 },
    { text: 'Found: a tile is drawn. Its number is the damage. An Eye counts the successful dice.', page: 41 },
    { text: 'Take the damage as Corruption, or lose a Companion, who absorbs damage equal to their Level.', page: 42 },
    { text: 'Moving twice in one turn is much riskier than once.' },
  ] },
  { id: 'battle', title: 'Battles', icon: 'M4 4l13 13M20 4 7 17M15 19l4-4M9 19l-4-4', points: [
    { text: 'Each round, roll one die per unit, five at most. 5 and 6 hit.', page: 28 },
    { text: 'Then roll misses again: one for each point of Leadership.', page: 30 },
    { text: 'Each side may play one Combat card every round.', page: 29 },
    { text: 'Against a city or Fortification, the attacker needs 6 in the first round.', page: 31 },
    { text: 'The attacker may stop after a round. If not, the defender may retreat.', page: 30 },
  ] },
  { id: 'siege', title: 'Strongholds and sieges', icon: 'M4 20V9h3v2.5h2.5V9h5v2.5H17V9h3v11h-6v-4a2 2 0 0 0-4 0v4Z', points: [
    { text: 'Defenders of a Stronghold may fall back inside. Only five units fit.', page: 31 },
    { text: 'Besiegers hit only on 6, and get one round per attack unless they weaken an Elite.', page: 32 },
    { text: 'To keep storming, attack again with another Army die, or a Character die if the army has a Leader, Companion, Nazgûl or Minion. Fresh troops may join by simply moving in.', page: 32 },
    { text: 'The besieged can attack out, or be freed by an army from next door.', page: 32 },
  ] },
  { id: 'politics', title: 'Nations and war', icon: 'M6 21V3M6 4h12l-3 4 3 4H6', points: [
    { text: 'Only a nation At War can attack, bring in figures with a Muster die, or cross other nations’ borders.', page: 35 },
    { text: 'A sleeping (Passive) nation can never reach At War. Wake it: a Companion in its city, the Fellowship declared there, or an enemy who enters.', page: 34 },
    { text: 'Every attack on a nation, and every settlement it loses, pushes it one step towards war.', page: 34 },
  ] },
  { id: 'mordor', title: 'Into Mordor', icon: 'M2 20 9 7l3.5 5L15 8l7 12ZM12.5 5.5V3', points: [
    { text: 'From Morannon or Minas Morgul you may enter Mordor at the start of a turn. Five steps remain.', page: 43 },
    { text: 'Every step draws a Hunt tile, without a roll. A tile with a Stop sign keeps you where you are.', page: 43 },
    { text: 'A turn without moving or hiding there costs 1 Corruption.', page: 43 },
  ] },
  { id: 'boxes', title: 'The boxes on the board', icon: 'M4 4h7v7H4ZM13 4h7v16h-7ZM4 13h7v7H4Z', points: [
    { text: 'Army boxes (three tall, pale boxes): only extra room. When a region is crowded, move figures into a free box and leave its numbered counter in the region. They still count as being there.', page: 26 },
    { text: 'A region holds ten units at most, with or without an Army box.', page: 26 },
    { text: 'Stronghold boxes (small, with pictures): for the defenders of a Stronghold under siege. The red ones are for any Shadow Stronghold. When the siege ends, the defenders go back to the map.', page: 31 },
    { text: 'Fellowship box: the figures and counters of the Companions still with the Ring-bearers. Guide box: their cards, the Guide on top.', page: 36 },
    { text: 'Hunt Box: dice set aside to hunt, every Eye rolled, and each die used to move the Fellowship.', page: 19 },
  ] },
  { id: 'dicehints', title: 'Good habits', icon: 'M9 18h6M10 21h4M12 3a6 6 0 0 1 3.5 10.8c-.6.5-.9 1.2-.9 2.2H9.4c0-1-.3-1.7-.9-2.2A6 6 0 0 1 12 3Z', points: [
    { text: 'Move the Fellowship about once a turn, early in the turn when the Hunt Box is emptiest of your own dice.' },
    { text: 'Rest in Lórien or another haven when Corruption climbs.' },
    { text: 'Get Gandalf the White and Aragorn: each gives you one more die every turn.' },
    { text: 'Wake Gondor and Rohan before the Shadow reaches them.' },
  ] },
];
/** The chapters that read differently when you play the Shadow. */
const DARK: Record<string, Pick<Chapter, 'title' | 'points'>> = {
  win: { title: 'How each side wins', points: [
    { text: 'You win at once when the Ring-bearers reach 12 Corruption.', page: 44 },
    { text: 'You also win with 10 points of the Free Peoples’ cities and Strongholds when a turn ends. A city is worth 1, a Stronghold 2.', page: 44 },
    { text: 'The Free Peoples win at once if the Ring-bearers reach the Crack of Doom first.', page: 44 },
    { text: 'They also win with 4 points of your cities and Strongholds when a turn ends. Never leave those empty.', page: 44 },
  ] },
  turn: { title: 'A turn', points: [
    { text: 'Take your dice back and draw one card from each of your two decks. Hold six cards at most.', page: 18 },
    { text: 'After the Fellowship Phase you may set dice aside to hunt: at most one for each Companion still with the Ring-bearers. One is always allowed.', page: 19 },
    { text: 'Roll the rest. Every Eye joins the Hunt.', page: 19 },
    { text: 'Take turns using one die each. The Free Peoples go first. Later you act alone: you have more dice.', page: 19 },
  ] },
  dice: { title: 'What each die does', points: [
    { text: 'Character (sword): fly your Nazgûl and move your Minions, or move or attack with one army that has a Nazgûl or Minion.', page: 20 },
    { text: 'Army (banner): move two armies, or attack with one.', page: 20 },
    { text: 'Muster (helmet): bring in figures of a nation At War, move a nation towards war, or bring in a Minion.', page: 20 },
    { text: 'Event (palantír): draw a card, or play any card. Other dice can play cards of their own kind.', page: 21 },
    { text: 'Eye: goes to the Hunt Box at once.', page: 21 },
    { text: 'Each Elven Ring the Free Peoples use comes to you. Once a turn you may use one to change a die.', page: 21 },
  ] },
  fellowship: { title: 'The Fellowship', points: [
    { text: 'The figure shows where the Fellowship was last seen. The counter shows how many steps it has gone since.', page: 38 },
    { text: 'Once revealed, it cannot move until it hides, and that costs a die.', page: 38 },
    { text: 'Nazgûl, an army or a Stronghold of yours where the Ring-bearers were last seen each let you roll a Hunt die again.', page: 41 },
  ] },
  hunt: { title: 'The Hunt', points: [
    { text: 'When the Fellowship moves, roll one die for each die in the Hunt Box, five at most. A 6 finds it. Each earlier move that turn makes it 1 easier.', page: 41 },
    { text: 'Found: a tile is drawn. Its number is the damage. An Eye counts your successful dice.', page: 41 },
    { text: 'The damage becomes Corruption, or kills a Companion.', page: 42 },
    { text: 'Losing Companions limits how many dice you may set aside, but leaves the Ring-bearers unprotected.', page: 19 },
  ] },
  mordor: { title: 'Into Mordor', points: [
    { text: 'From Morannon or Minas Morgul the Ring-bearers may enter Mordor. Five steps remain.', page: 43 },
    { text: 'There every step draws a tile, without a roll. An Eye counts every die in the Hunt Box, so fill it.', page: 43 },
    { text: 'Your red tiles can stop them. A turn without moving or hiding costs them 1 Corruption.', page: 43 },
  ] },
  dicehints: { title: 'Good habits', points: [
    { text: 'Get your nations to war early: only then can they attack and grow.' },
    { text: 'Bring in Saruman, the Witch-king and the Mouth of Sauron: each gives you one more die every turn.' },
    { text: 'Lost Shadow units come back as reinforcements. Theirs never do, so an even trade is good for you.' },
    { text: 'Besiege a Stronghold with plenty of units, and keep guards at home.' },
  ] },
};
export const chapters = (me: 0 | 1): Chapter[] => (me === 0 ? FREE : FREE.map((c) => ({ ...c, ...DARK[c.id] })));
/** Which chapter helps with what is being asked. */
export const TOPIC: Record<string, string> = {
  action: 'dice', action_dice: 'turn', declare: 'fellowship', revealed_at: 'fellowship', hunt_casualty: 'hunt', guide_ability: 'hunt', hunt_card: 'hunt', enter_mordor: 'mordor',
  hunt_dice: 'hunt', hunt: 'hunt', hunt_reroll: 'hunt', rival: 'turn', combat_card: 'battle', battle: 'battle', reroll: 'battle', casualty: 'battle', press_on: 'battle', retreat: 'battle', advance: 'battle', into_siege: 'siege',
};
