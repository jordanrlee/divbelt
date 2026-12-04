import type { CharacterSummary } from '@divbelt/characters';

export const character = (name: string, over: Partial<CharacterSummary> = {}): CharacterSummary => ({
  name,
  level: 50,
  className: 'Titan',
  league: 'Runes of Aldur',
  leagueSlug: 'runesofaldur',
  updated: null,
  isCurrent: false,
  listed: true,
  ...over,
});
