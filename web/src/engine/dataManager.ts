import starters from '@data/cards/starters.json';
import market from '@data/cards/market.json';
import villains from '@data/villains/villains.json';
import darkArts from '@data/dark_arts/dark_arts.json';
import locations from '@data/locations/locations.json';
import heroes from '@data/heroes/heroes.json';
import proficiencies from '@data/heroes/proficiencies.json';
import campaign from '@data/campaign/campaign.json';
import houseDice from '@data/heroes/house_dice.json';
import horcruxes from '@data/horcrux/horcrux.json';
import type {
  CampaignGame,
  CardDefinition,
  DarkArtDefinition,
  EffectData,
  HeroDefinition,
  HorcruxDefinition,
  LocationDefinition,
  ProficiencyDefinition,
  VillainDefinition,
} from './types';

const cardDatabase: Record<string, CardDefinition> = {
  ...(starters as Record<string, CardDefinition>),
  ...(market as Record<string, CardDefinition>),
};

const villainDatabase = villains as Record<string, VillainDefinition>;
const darkArtsDatabase = darkArts as Record<string, DarkArtDefinition>;
const locationDatabase = locations as Record<string, LocationDefinition>;
const heroDatabase = heroes as Record<string, HeroDefinition>;
const proficiencyDatabase = proficiencies as Record<string, ProficiencyDefinition>;
const horcruxDatabase = horcruxes as Record<string, HorcruxDefinition>;
const campaignGames = (campaign as { games: CampaignGame[] }).games;
const houseDiceDatabase = houseDice as Record<
  string,
  { id: string; name: string; faces: { face: number; effect: EffectData }[] }
>;

export function getHouseDice(diceId: string) {
  return houseDiceDatabase[diceId];
}

export function getHouseDiceIds(): string[] {
  return Object.keys(houseDiceDatabase);
}

export function getCard(cardId: string): CardDefinition | undefined {
  return cardDatabase[cardId];
}

export function getVillain(villainId: string): VillainDefinition | undefined {
  return villainDatabase[villainId];
}

export function getDarkArt(darkArtId: string): DarkArtDefinition | undefined {
  return darkArtsDatabase[darkArtId];
}

export function getLocation(locationId: string): LocationDefinition | undefined {
  return locationDatabase[locationId];
}

export function getHero(heroId: string): HeroDefinition | undefined {
  return heroDatabase[heroId];
}

export function getProficiency(proficiencyId: string): ProficiencyDefinition | undefined {
  return proficiencyDatabase[proficiencyId];
}

export function getHorcrux(horcruxId: string): HorcruxDefinition | undefined {
  return horcruxDatabase[horcruxId];
}

export function getHorcruxIds(): string[] {
  return Object.keys(horcruxDatabase);
}

export function cardHasKeyword(card: CardDefinition | undefined, keyword: string): boolean {
  if (!card) return false;
  if (keyword === 'house_dice' && card.house_dice) return true;
  return (card.keywords ?? []).includes(keyword);
}

export function getCampaignGame(gameNumber: number): CampaignGame | undefined {
  return campaignGames.find((g) => g.number === gameNumber);
}

export function getStartingDeck(heroId: string): string[] {
  const hero = getHero(heroId);
  if (!hero) return [];
  const result: string[] = [];
  for (const entry of hero.starter_cards) {
    for (let i = 0; i < entry.quantity; i += 1) {
      result.push(entry.card_id);
    }
  }
  return result;
}

export function buildMarketDeck(gameNumber: number): string[] {
  const gameConfig = getCampaignGame(gameNumber);
  if (!gameConfig) return [];
  const sets = new Set(gameConfig.market_card_sets);
  const result: string[] = [];
  for (const card of Object.values(cardDatabase)) {
    const cardSets = card.set ?? [];
    if (cardSets.some((s) => sets.has(s))) {
      const qty = card.quantity ?? 1;
      for (let i = 0; i < qty; i += 1) {
        result.push(card.id);
      }
    }
  }
  return result;
}

export function buildVillainDeck(gameNumber: number): string[] {
  const gameConfig = getCampaignGame(gameNumber);
  if (!gameConfig) return [];
  return [...gameConfig.villain_pool];
}

export function buildDarkArtsDeck(gameNumber: number): string[] {
  const gameConfig = getCampaignGame(gameNumber);
  if (!gameConfig) return [];
  return [...gameConfig.dark_arts_deck];
}

export function buildLocationDeck(gameNumber: number): string[] {
  const gameConfig = getCampaignGame(gameNumber);
  if (!gameConfig) return [];
  return [...gameConfig.location_pool];
}

export function getVillainSlots(gameNumber: number): number {
  return getCampaignGame(gameNumber)?.villain_slots ?? 1;
}

export { cardDatabase, villainDatabase, darkArtsDatabase, locationDatabase, heroDatabase };
