// The 96 Event cards. What they do is told here in our own words: the cards in the box have the full text.
// Card numbers run 0-23 for the Character deck and 24-47 for the Strategy deck, in the order printed on the cards.

export type CardType = 'character' | 'army' | 'muster';
export type Combat =
  | 'It is a Gift' | 'Blade of Westernesse' | 'Mighty Attack' | 'Servant of the Secret Fire' | 'Andúril' | 'Heroic Death' | 'Daring Defiance'
  | 'Fateful Strike' | 'Sudden Strike' | 'Brave Stand' | 'Ents’ Rage' | 'Huorn-dark' | 'Nameless Wood' | 'Daylight' | 'No Quarter'
  | 'Advantageous Position' | 'Scouts' | 'Shield-wall' | 'Confusion' | 'Charge' | 'Valour'
  | 'One for the Dark Lord' | 'Cruel as Death' | 'They are Terrible' | 'Dread and Despair' | 'Foul Stench' | 'Black Breath' | 'Words of Power'
  | 'Durin’s Bane' | 'Devilry of Orthanc' | 'Deadly Strife' | 'Onslaught' | 'Relentless Assault' | 'Great Host' | 'Mûmakil' | 'Swarm of Bats'
  | 'We Come to Kill' | 'Desperate Battle';

/** When a Combat card acts (the number in its corner), and what it does. */
export const COMBAT: Record<Combat, { order: number; does: string }> = {
  'It is a Gift': { order: 3, does: 'Fellowship in the battle’s region: +1 to your rolls and re-rolls.' },
  'Blade of Westernesse': { order: 6, does: 'With Merry or Pippin: spend a re-roll hit to slay a Minion.' },
  'Mighty Attack': { order: 4, does: 'A Companion gives up Leadership to turn a miss into a hit.' },
  'Servant of the Secret Fire': { order: 3, does: 'With Gandalf: +1 to your Combat roll.' },
  'Andúril': { order: 4, does: 'Strider turns one miss into a hit, Aragorn up to two, for their Leadership.' },
  'Heroic Death': { order: 6, does: 'A Leader dies to cancel one hit, or a Companion to cancel hits up to their Level.' },
  'Daring Defiance': { order: 0, does: 'Companions give up their Leadership to cancel the Shadow’s card.' },
  'Fateful Strike': { order: 6, does: 'A re-roll hit also slays a Nazgûl; two can slay a Minion instead.' },
  'Sudden Strike': { order: 2, does: 'Attack first with dice equal to your Leadership.' },
  'Brave Stand': { order: 3, does: 'The Shadow rolls one die less for each Companion.' },
  'Ents’ Rage': { order: 3, does: 'In Rohan, Fangorn or Orthanc: +2 to your Combat roll.' },
  'Huorn-dark': { order: 3, does: 'In Rohan, Fangorn or Orthanc: the Shadow rolls two dice at most.' },
  'Nameless Wood': { order: 5, does: 'In Rohan, Fangorn or Orthanc: if you hit at all, two more hits.' },
  'Daylight': { order: 3, does: 'The Shadow rolls three dice at most.' },
  'No Quarter': { order: 5, does: 'If you hit at all, one more hit.' },
  'Advantageous Position': { order: 3, does: 'Battle inside a Free Peoples nation: −1 to the Shadow’s Combat roll.' },
  'Scouts': { order: 1, does: 'Defending in the field: fall back before any dice are rolled.' },
  'Shield-wall': { order: 6, does: 'If the enemy hit twice or more, cancel one hit.' },
  'Confusion': { order: 4, does: 'Each 1 the Shadow rolls hits its own army and cannot be re-rolled.' },
  'Charge': { order: 2, does: 'Your Elites attack first.' },
  'Valour': { order: 3, does: 'With an Elite: +1 to your Combat roll.' },
  'One for the Dark Lord': { order: 3, does: 'Fellowship in the battle’s region: +1 to your rolls and re-rolls.' },
  'Cruel as Death': { order: 3, does: 'Give up two Nazgûl Leadership for +1 to your Combat roll.' },
  'They are Terrible': { order: 4, does: 'Give up one Nazgûl Leadership for +1 to your re-roll.' },
  'Dread and Despair': { order: 3, does: 'Each Nazgûl Leadership given up costs the Free Peoples a die.' },
  'Foul Stench': { order: 3, does: 'If the Nazgûl match the enemy’s Leadership, the enemy gets no re-roll.' },
  'Black Breath': { order: 6, does: 'A re-roll hit also slays a Leader, or a Companion of that Level or less.' },
  'Words of Power': { order: 1, does: 'One Companion’s Leadership and abilities are lost this round.' },
  'Durin’s Bane': { order: 2, does: 'Within two regions of Moria: attack first with three dice, hitting on 4.' },
  'Devilry of Orthanc': { order: 3, does: 'Isengard units against a Stronghold: +1 to your Combat roll.' },
  'Deadly Strife': { order: 3, does: 'Both armies: +2 to all rolls.' },
  'Onslaught': { order: 7, does: 'Afterwards, lose up to four hits of your own: each rolls a die that hits on 4.' },
  'Relentless Assault': { order: 3, does: 'First take up to two hits yourself, for +1 to your Combat roll each.' },
  'Great Host': { order: 7, does: 'Afterwards, with twice the enemy’s units, one more hit.' },
  'Mûmakil': { order: 3, does: 'With a Southron Elite: +1 to your Combat roll, and a hit more if you hit most.' },
  'Swarm of Bats': { order: 0, does: 'Cancel the Free Peoples’ card, or +1 to your re-roll if there is none.' },
  'We Come to Kill': { order: 7, does: 'Afterwards, your Elites attack again.' },
  'Desperate Battle': { order: 3, does: 'Both armies: +1 to all rolls.' },
};

export interface Card { name: string; type: CardType; combat: Combat; does: string }
const card = (name: string, type: CardType, combat: Combat, does: string): Card => ({ name, type, combat, does });

export const CARDS: readonly [readonly Card[], readonly Card[]] = [
  [
    card('Elven Cloaks', 'character', 'It is a Gift', 'One good Hunt tile for Mordor: no damage.'),
    card('Elven Rope', 'character', 'It is a Gift', 'One good Hunt tile for Mordor: no damage.'),
    card('Phial of Galadriel', 'character', 'It is a Gift', 'One good Hunt tile for Mordor: it heals 2 Corruption.'),
    card('Sméagol Helps Nice Master', 'character', 'It is a Gift', 'One good Hunt tile for Mordor: it heals 1 Corruption.'),
    card('Mithril Coat and Sting', 'character', 'Blade of Westernesse', 'Stays on the table: once, swap a Hunt tile for another.'),
    card('Axe and Bow', 'character', 'Mighty Attack', 'Stays while Gimli or Legolas is in the Fellowship: once, 1 less Hunt damage.'),
    card('Horn of Gondor', 'character', 'Mighty Attack', 'Stays while Boromir is in the Fellowship: once, 1 less Hunt damage.'),
    card('Wizard’s Staff', 'character', 'Servant of the Secret Fire', 'Stays while Gandalf the Grey is in the Fellowship: once, no Hunt tile is drawn.'),
    card('Athelas', 'character', 'Andúril', 'Three dice, each 5 or more heals 1 Corruption (3 or more with Strider as Guide).'),
    card('There is Another Way', 'character', 'Heroic Death', 'Heal 1. With Gollum as Guide, also hide or move the Fellowship.'),
    card('I Will Go Alone', 'character', 'Daring Defiance', 'Companions leave, one region further than usual. Heal 1.'),
    card('Bilbo’s Song', 'character', 'Fateful Strike', 'Heal 1, or 2 with Gollum as Guide.'),
    card('Mirror of Galadriel', 'character', 'Heroic Death', 'Turn a Character die into Will of the West. Heal 1 if the Fellowship is in Lórien.'),
    card('Challenge of the King', 'character', 'Sudden Strike', 'Strider or Aragorn risks his life to remove Eye tiles for good.'),
    card('Gwaihir the Windlord', 'character', 'Daring Defiance', 'Companions leave or move as if Level 4, even into a siege.'),
    card('We Prove the Swifter', 'character', 'Daring Defiance', 'Companions leave or move two regions further, even into a siege.'),
    card('There and Back Again', 'character', 'Brave Stand', 'Companions leave, one region further. Gimli or Legolas in the north-east rouses Dwarves, Elves and the North.'),
    card('The Eagles are Coming!', 'character', 'Heroic Death', 'Near an army with a Companion, Nazgûl die on 5 or more and the rest flee.'),
    card('The Ents Awake: Treebeard', 'character', 'Ents’ Rage', 'With Gandalf the White: three dice hit the army in Orthanc on 4 or more.'),
    card('The Ents Awake: Huorns', 'character', 'Huorn-dark', 'With Gandalf the White: three dice hit the army in Orthanc on 4 or more.'),
    card('The Ents Awake: Entmoot', 'character', 'Nameless Wood', 'With Gandalf the White: three dice hit the army in Orthanc on 4 or more.'),
    card('Dead Men of Dunharrow', 'character', 'Sudden Strike', 'Strider or Aragorn goes from Rohan to Erech, Lamedon or Pelargir and drives out the Shadow.'),
    card('House of the Stewards', 'character', 'Brave Stand', 'Boromir in Gondor raises a unit. Draw two Strategy cards.'),
    card('The Grey Company', 'character', 'Brave Stand', 'With Strider or Aragorn, a Regular becomes an Elite. Draw two Strategy cards.'),

    card('The Last Battle', 'army', 'Daylight', 'Stays while Aragorn’s army is abroad: Fellowship dice skip the Hunt Box.'),
    card('A Power too Great', 'army', 'No Quarter', 'Elves advance. While it stays, Lórien, Rivendell and the Grey Havens are safe.'),
    card('The Power of Tom Bombadil', 'army', 'Advantageous Position', 'The North advances. While it stays, the Shire, Buckland and the Old Forest are safe.'),
    card('Book of Mazarbul', 'muster', 'Advantageous Position', 'Move Companions. One in Erebor or Ered Luin brings the Dwarves to war.'),
    card('The Spirit of Mordor', 'army', 'Scouts', 'Five dice hit a mixed Shadow army on 5 or more.'),
    card('Faramir’s Rangers', 'army', 'Shield-wall', 'Three dice hit an army near Osgiliath on 5 or more. An army there gets a unit and a Leader.'),
    card('Fear! Fire! Foes!', 'muster', 'Shield-wall', 'Move Companions. One in the Shire or Bree brings the North to war.'),
    card('Wisdom of Elrond', 'muster', 'Confusion', 'Activate a nation and advance it one step.'),
    card('The Red Arrow', 'muster', 'Scouts', 'If Gondor is active: Rohan advances and gets a unit and a Leader in Edoras.'),
    card('Help Unlooked For', 'army', 'No Quarter', 'Attack a besieging army from outside: it rolls fewer dice.'),
    card('Paths of the Woses', 'army', 'Sudden Strike', 'If Rohan is At War, an army there goes straight to Minas Tirith.'),
    card('Through a Day and a Night', 'army', 'Confusion', 'An army with a Companion moves up to two regions.'),
    card('Cirdan’s Ships', 'muster', 'Charge', 'If the Elves are At War, two Elven units join an army on the coast.'),
    card('Guards of the Citadel', 'muster', 'Charge', 'A Gondor unit and a Leader in Minas Tirith.'),
    card('Celeborn’s Galadhrim', 'muster', 'Daylight', 'An Elven unit in Lórien. Draw a Strategy card.'),
    card('Riders of Théoden', 'muster', 'Daylight', 'A Rohan unit and a Leader in Edoras or with a Companion in Rohan.'),
    card('Grimbeorn the Old, Son of Beorn', 'muster', 'Scouts', 'A North unit and a Leader in Carrock.'),
    card('Imrahil of Dol Amroth', 'muster', 'Shield-wall', 'A Gondor unit and a Leader in Dol Amroth.'),
    card('King Brand’s Men', 'muster', 'Shield-wall', 'Two North Regulars in Dale. Draw a Strategy card.'),
    card('Swords in Eriador', 'muster', 'Advantageous Position', 'A North unit in the Shire and a Dwarven one in Ered Luin. Draw a Strategy card.'),
    card('Kindred of Glorfindel', 'muster', 'Advantageous Position', 'An Elven unit in Rivendell. Draw a Strategy card.'),
    card('Dain Ironfoot’s Guard', 'muster', 'Valour', 'A Dwarven unit and a Leader in Erebor.'),
    card('Éomer, Son of Éomund', 'muster', 'Valour', 'A Rohan unit and a Leader in a free settlement of Rohan.'),
    card('Thranduil’s Archers', 'muster', 'Valour', 'An Elven unit in the Woodland Realm. Draw a Strategy card.'),
  ],
  [
    card('Shelob’s Lair', 'character', 'One for the Dark Lord', 'One bad Hunt tile for Mordor: a die roll of damage, and the Fellowship stays on its step.'),
    card('The Ring is Mine!', 'character', 'One for the Dark Lord', 'One bad Hunt tile for Mordor: an Eye. The Fellowship is revealed and stays on its step.'),
    card('On, On They Went', 'character', 'One for the Dark Lord', 'One bad Hunt tile for Mordor: 3 damage, and the Fellowship stays on its step.'),
    card('Give it to Uss!', 'character', 'One for the Dark Lord', 'One bad Hunt tile for Mordor: 1 damage. The Fellowship is revealed and stays on its step.'),
    card('Orc Patrol', 'character', 'Cruel as Death', 'Fellowship outside the settlements: draw a Hunt tile.'),
    card('Isildur’s Bane', 'character', 'Cruel as Death', 'Fellowship outside the settlements: draw a Hunt tile. Only the Ring can take the damage.'),
    card('Foul Thing from the Deep', 'character', 'They are Terrible', 'Fellowship outside the settlements: draw a Hunt tile. Damage kills a random Companion.'),
    card('Candles of Corpses', 'character', 'Dread and Despair', 'Fellowship outside the settlements: three dice, each 4 or more adds 1 Corruption (only 6 with Gollum).'),
    card('Nazgûl Search', 'character', 'Foul Stench', 'Move the Nazgûl. One with the Fellowship reveals it.'),
    card('Cruel Weather', 'character', 'Cruel as Death', 'Push the Fellowship into a region next to it.'),
    card('The Nazgûl Strike!', 'character', 'Black Breath', 'Move the Nazgûl. One with the Fellowship hunts it, or removes a card from the table.'),
    card('Morgul Wound', 'character', 'Black Breath', 'Revealed Fellowship: 2 Corruption if it has 3 or less, otherwise 1.'),
    card('Lure of the Ring', 'character', 'They are Terrible', 'Revealed Fellowship: a random Companion dies, or costs Corruption equal to their Level.'),
    card('The Breaking of the Fellowship', 'character', 'Dread and Despair', 'Revealed Fellowship: a Hunt tile says how many Companions must leave.'),
    card('Worn with Sorrow and Toil', 'character', 'Words of Power', 'Stays: each Companion lost to the Hunt can also cost a Character card.'),
    card('Flocks of Crebain', 'character', 'They are Terrible', 'Stays: once, +1 to a Hunt roll.'),
    card('Balrog of Moria', 'character', 'Durin’s Bane', 'Stays: once, an extra Hunt tile when the Fellowship passes Moria.'),
    card('The Lidless Eye', 'character', 'Words of Power', 'Turn up to three dice into Eyes.'),
    card('Dreadful Spells', 'character', 'Devilry of Orthanc', 'Nazgûl with an army each roll a die at a nearby army, hitting on 5.'),
    card('Grond, Hammer of the Underworld', 'character', 'Dread and Despair', 'The Witch-king’s siege attack lasts three rounds.'),
    card('The Palantír of Orthanc', 'character', 'Cruel as Death', 'Stays while Saruman does: playing a card with an Event die draws another.'),
    card('Wormtongue', 'character', 'Foul Stench', 'Stays while Saruman does: Rohan is hard to rouse.'),
    card('The Ringwraiths Are Abroad', 'character', 'Words of Power', 'Move the Nazgûl, then move two armies with them or attack with one.'),
    card('The Black Captain Commands', 'character', 'Foul Stench', 'Two Nazgûl join the Witch-king, or all move. Then his army moves or attacks.'),

    card('Return to Valinor', 'army', 'Deadly Strife', 'If you hold an Elven Stronghold, Elves elsewhere are hit on 6.'),
    card('The Fighting Uruk-hai', 'army', 'Onslaught', 'With Saruman, an Isengard siege attack lasts three rounds.'),
    card('Denethor’s Folly', 'army', 'Devilry of Orthanc', 'Minas Tirith under siege loses a Leader. While it stays, no Combat cards there.'),
    card('The Day Without Dawn', 'army', 'Relentless Assault', 'If all Shadow nations are At War, Will of the West dice are lost.'),
    card('Threats and Promises', 'muster', 'Devilry of Orthanc', 'Stays: passive nations cannot be advanced with a Muster die.'),
    card('Stormcrow', 'muster', 'Great Host', 'A nation at peace that hosts the Fellowship or a Companion steps back and loses a figure.'),
    card('Shadows Gather', 'army', 'Mûmakil', 'An army moves up to three regions to join another.'),
    card('The Shadow Lengthens', 'army', 'Mûmakil', 'Two armies move up to two regions to join others.'),
    card('The Shadow is Moving', 'army', 'Swarm of Bats', 'If all Shadow nations are At War, four armies move.'),
    card('Corsairs of Umbar', 'army', 'Deadly Strife', 'If the Southrons are At War, an army sails from Umbar to the coast of Gondor.'),
    card('Rage of the Dunlendings', 'muster', 'Relentless Assault', 'If Isengard is At War, two Regulars near Dunland, and up to four more units join them.'),
    card('Return of the Witch-king', 'muster', 'Swarm of Bats', 'The Witch-king goes to Angmar, with two Regulars and an Elite.'),
    card('Half-orcs and Goblin-men', 'army', 'We Come to Kill', 'If Isengard is At War, an Isengard unit joins any army.'),
    card('Olog-hai', 'army', 'We Come to Kill', 'If Sauron is At War, a Sauron unit joins any army.'),
    card('Hill-trolls', 'army', 'We Come to Kill', 'If Sauron is At War, two Sauron Regulars become Elites.'),
    card('A New Power is Rising', 'muster', 'Great Host', 'With Saruman: two units each in North Dunland, South Dunland and Orthanc.'),
    card('Many Kings to the Service of Mordor', 'muster', 'Great Host', 'Two Southron Regulars in each of three settlements.'),
    card('The King is Revealed', 'muster', 'Relentless Assault', 'If Aragorn is in play, five Regulars and a Nazgûl in Minas Morgul.'),
    card('Shadows on the Misty Mountains', 'muster', 'Onslaught', 'Two Sauron units and a Nazgûl in Mount Gram or Moria.'),
    card('Orcs Multiplying Again', 'muster', 'Onslaught', 'Three Sauron Regulars each in Dol Guldur and Mount Gundabad.'),
    card('Horde From the East', 'muster', 'Deadly Strife', 'If the Southrons are At War, five Regulars on the eastern edge.'),
    card('Monsters Roused', 'muster', 'Desperate Battle', 'A Regular each in Angmar, the Ettenmoors and the Weather Hills, and an Elite in the Trollshaws.'),
    card('Musterings of Long-planned War', 'muster', 'Desperate Battle', 'If all Shadow nations are At War, five Southrons in Gorgoroth and five Regulars in Nurn.'),
    card('Pits of Mordor', 'muster', 'Desperate Battle', 'If Sauron is At War, two Regulars in each of three Strongholds.'),
  ],
];
export const pileOf = (c: number): 0 | 1 => (c < 24 ? 0 : 1);

const find = (side: 0 | 1, name: string): number => {
  const i = CARDS[side].findIndex((c) => c.name === name);
  if (i < 0) throw new Error(`No card called ${name}`);
  return i;
};
// Cards that stay on the table.
export const MITHRIL_COAT = find(0, 'Mithril Coat and Sting'), AXE_AND_BOW = find(0, 'Axe and Bow'), HORN_OF_GONDOR = find(0, 'Horn of Gondor');
export const WIZARDS_STAFF = find(0, 'Wizard’s Staff'), LAST_BATTLE = find(0, 'The Last Battle');
export const POWER_TOO_GREAT = find(0, 'A Power too Great'), TOM_BOMBADIL = find(0, 'The Power of Tom Bombadil');
export const WORN_WITH_SORROW = find(1, 'Worn with Sorrow and Toil'), CREBAIN = find(1, 'Flocks of Crebain'), BALROG = find(1, 'Balrog of Moria');
export const PALANTIR = find(1, 'The Palantír of Orthanc'), WORMTONGUE = find(1, 'Wormtongue');
export const DENETHORS_FOLLY = find(1, 'Denethor’s Folly'), THREATS = find(1, 'Threats and Promises');
export const STAYS: readonly [readonly number[], readonly number[]] = [
  [MITHRIL_COAT, AXE_AND_BOW, HORN_OF_GONDOR, WIZARDS_STAFF, LAST_BATTLE, POWER_TOO_GREAT, TOM_BOMBADIL],
  [WORN_WITH_SORROW, CREBAIN, BALROG, PALANTIR, WORMTONGUE, DENETHORS_FOLLY, THREATS],
];
/** The first four cards of each Character deck put a special tile in the Hunt. */
export const addsTile = (card: number): boolean => card < 4;
