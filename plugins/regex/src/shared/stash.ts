/** One item property the stash and vendor builder can search for. */
export interface StashProperty {
  id: string;
  label: string;
  /** The fragment without a value; empty when the property needs one. */
  plain: string;
  /** The fragment with a minimum, where "{n}" stands for the number pattern; empty when it takes none. */
  withMin: string;
  group: 'Defence' | 'Resistance' | 'Attribute' | 'Offence' | 'Utility';
}

/** Short fragments for common item lines, written for the English client. */
export const STASH_PROPERTIES: readonly StashProperty[] = [
  { id: 'life', label: 'Maximum life', plain: 'm life', withMin: '{n} to maximum life', group: 'Defence' },
  { id: 'mana', label: 'Maximum mana', plain: 'm mana', withMin: '{n} to maximum mana', group: 'Defence' },
  {
    id: 'es',
    label: 'Energy shield',
    plain: 'energy sh',
    withMin: '{n} to maximum energy',
    group: 'Defence',
  },
  { id: 'spirit', label: 'Spirit', plain: 'spirit', withMin: '{n} to spirit', group: 'Defence' },
  {
    id: 'fire',
    label: 'Fire resistance',
    plain: 'fire res',
    withMin: '{n}% to fire res',
    group: 'Resistance',
  },
  {
    id: 'cold',
    label: 'Cold resistance',
    plain: 'cold res',
    withMin: '{n}% to cold res',
    group: 'Resistance',
  },
  {
    id: 'lightning',
    label: 'Lightning resistance',
    plain: 'ning res',
    withMin: '{n}% to lightning res',
    group: 'Resistance',
  },
  {
    id: 'chaos',
    label: 'Chaos resistance',
    plain: 'chaos res',
    withMin: '{n}% to chaos res',
    group: 'Resistance',
  },
  {
    id: 'allres',
    label: 'All elemental resistances',
    plain: 'all ele',
    withMin: '{n}% to all ele',
    group: 'Resistance',
  },
  { id: 'str', label: 'Strength', plain: 'to str', withMin: '{n} to str', group: 'Attribute' },
  { id: 'dex', label: 'Dexterity', plain: 'to dex', withMin: '{n} to dex', group: 'Attribute' },
  { id: 'int', label: 'Intelligence', plain: 'to int', withMin: '{n} to int', group: 'Attribute' },
  { id: 'allattr', label: 'All attributes', plain: 'all att', withMin: '{n} to all att', group: 'Attribute' },
  {
    id: 'levels',
    label: 'Skill levels',
    plain: 'level of all',
    withMin: '{n} to level of all',
    group: 'Offence',
  },
  {
    id: 'physpct',
    label: 'Increased physical damage',
    plain: 'd phys',
    withMin: '{n}% increased phys',
    group: 'Offence',
  },
  { id: 'addphys', label: 'Added physical damage', plain: 'adds.*phys', withMin: '', group: 'Offence' },
  {
    id: 'addele',
    label: 'Added elemental damage',
    plain: 'adds.*(fire|cold|ning)',
    withMin: '',
    group: 'Offence',
  },
  {
    id: 'spell',
    label: 'Spell damage',
    plain: 'spell dam',
    withMin: '{n}% increased spell',
    group: 'Offence',
  },
  {
    id: 'aspd',
    label: 'Attack speed',
    plain: 'attack sp',
    withMin: '{n}% increased attack sp',
    group: 'Offence',
  },
  { id: 'cspd', label: 'Cast speed', plain: 'cast sp', withMin: '{n}% increased cast', group: 'Offence' },
  {
    id: 'crit',
    label: 'Critical hit chance',
    plain: 'hit ch',
    withMin: '{n}% increased crit',
    group: 'Offence',
  },
  {
    id: 'critdmg',
    label: 'Critical damage bonus',
    plain: 'damage bon',
    withMin: '{n}% to crit',
    group: 'Offence',
  },
  { id: 'move', label: 'Movement speed', plain: 'movem', withMin: '{n}% increased movem', group: 'Utility' },
  {
    id: 'rarity',
    label: 'Rarity of items found',
    plain: 'rarity of',
    withMin: '{n}% increased rarity',
    group: 'Utility',
  },
  { id: 'quality', label: 'Quality', plain: 'quality', withMin: 'quality: \\+{n}%', group: 'Utility' },
  { id: 'ilvl', label: 'Item level', plain: '', withMin: 'item level: {n}', group: 'Utility' },
];

export const stashProperty = (id: string): StashProperty | undefined =>
  STASH_PROPERTIES.find((p) => p.id === id);
