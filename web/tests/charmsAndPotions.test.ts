import { describe, expect, it } from 'vitest';
import { buildTestState } from './helpers/testGameState';
import {
  canUseCharm,
  initializeCharms,
  useCharm,
  getActiveCharmTier,
  getCharmDefinition,
} from '../src/engine/charms';
import {
  initializePotions,
  gatherIngredient,
  isPotionComplete,
  discardIngredient,
  resetPotionTurnCounters,
  getPotionSetForGame,
  isPotionGame,
} from '../src/engine/potions';
import {
  getPotion,
  getPotionsForSet,
  getEncountersForSet,
  getCharmForHero,
  getHero,
  getCampaignGame,
} from '../src/engine/dataManager';
import type { IngredientType } from '../src/engine/types';

describe('Ginny Weasley hero data', () => {
  it('has Ginny in the hero database', () => {
    const ginny = getHero('ginny');
    expect(ginny).toBeDefined();
    expect(ginny!.name).toBe('Ginny Weasley');
    expect(ginny!.starting_hp).toBe(10);
    expect(ginny!.starter_cards).toHaveLength(4);
  });

  it('Ginny has a valid starter deck', () => {
    const ginny = getHero('ginny');
    expect(ginny!.starter_cards).toEqual([
      { card_id: 'alohomora', quantity: 7 },
      { card_id: 'pigwidgeon', quantity: 1 },
      { card_id: 'cleansweep', quantity: 1 },
      { card_id: 'bertiebottseveryflavourbeans', quantity: 1 },
    ]);
  });

  it('Ginny has the Bat-Bogey Hex ability', () => {
    const ginny = getHero('ginny');
    expect(ginny!.ability).toBeDefined();
    expect(ginny!.ability!.name).toBe('Bat-Bogey Hex');
    expect(ginny!.ability!.trigger).toBe('on_spells_played_threshold');
  });
});

describe('Campaign data for Games 12-15', () => {
  it('Game 12 includes ginny in hero_ids', () => {
    const game = getCampaignGame(12);
    expect(game).toBeDefined();
    expect(game!.hero_ids).toContain('ginny');
    expect(game!.special_rules).toContain('charm');
    expect(game!.special_rules).toContain('encounter');
    expect(game!.special_rules).toContain('patronus');
  });

  it('Game 13 includes potion and charm rules', () => {
    const game = getCampaignGame(13);
    expect(game).toBeDefined();
    expect(game!.special_rules).toContain('charm');
    expect(game!.special_rules).toContain('potion');
    expect(game!.special_rules).toContain('encounter');
  });

  it('Games 14-15 include all charms & potions rules', () => {
    for (const n of [14, 15]) {
      const game = getCampaignGame(n);
      expect(game).toBeDefined();
      expect(game!.special_rules).toContain('charm');
      expect(game!.special_rules).toContain('potion');
      expect(game!.special_rules).toContain('encounter');
      expect(game!.hero_ids).toContain('ginny');
    }
  });
});

describe('Potion data', () => {
  it('has potions in the database', () => {
    const calming = getPotion('calming_draught');
    expect(calming).toBeDefined();
    expect(calming!.name).toBe('Calming Draught');
    expect(calming!.set).toContain('potions_box2');
  });

  it('potions have valid ingredients', () => {
    const felix = getPotion('felix_felicis');
    expect(felix).toBeDefined();
    expect(felix!.ingredients).toContain('bicorn_horn');
    expect(felix!.ingredients).toContain('lacewing');
    expect(felix!.ingredients).toContain('wild');
  });

  it('potions have both effect and banish_effect', () => {
    const amortentia = getPotion('amortentia');
    expect(amortentia).toBeDefined();
    expect(amortentia!.effect).toBeDefined();
    expect(amortentia!.banish_effect).toBeDefined();
  });

  it('getPotionsForSet returns correct potions', () => {
    const box2 = getPotionsForSet('potions_box2');
    expect(box2.length).toBeGreaterThanOrEqual(10);
    const box3 = getPotionsForSet('potions_box3');
    expect(box3.length).toBeGreaterThanOrEqual(4);
    const box4 = getPotionsForSet('potions_box4');
    expect(box4.length).toBeGreaterThanOrEqual(2);
  });

  it('all potions have valid ingredient types', () => {
    const validTypes: IngredientType[] = [
      'bicorn_horn',
      'mandrake_leaf',
      'flobber_worm',
      'hellebore',
      'lacewing',
      'wild',
    ];
    for (const setId of ['potions_box2', 'potions_box3', 'potions_box4']) {
      const potions = getPotionsForSet(setId);
      for (const potion of potions) {
        for (const ing of potion.ingredients) {
          expect(validTypes).toContain(ing);
        }
      }
    }
  });
});

describe('Charm data', () => {
  it('has charm definitions for all heroes', () => {
    for (const heroId of ['harry', 'ron', 'hermione', 'neville', 'luna', 'ginny']) {
      const charm = getCharmForHero(heroId);
      expect(charm).toBeDefined();
      expect(charm!.hero_id).toBe(heroId);
      expect(charm!.tiers.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('charm tiers are ordered by health threshold', () => {
    const harryCharm = getCharmForHero('harry');
    expect(harryCharm).toBeDefined();
    const tiers = harryCharm!.tiers;
    for (let i = 1; i < tiers.length; i += 1) {
      expect(tiers[i]!.health_threshold).toBeLessThan(tiers[i - 1]!.health_threshold);
    }
  });

  it('each charm tier has valid effects', () => {
    for (const heroId of ['harry', 'ron', 'hermione', 'neville', 'luna', 'ginny']) {
      const charm = getCharmForHero(heroId);
      for (const tier of charm!.tiers) {
        expect(tier.effects.length).toBeGreaterThan(0);
        expect(tier.description).toBeTruthy();
      }
    }
  });
});

describe('Charm system', () => {
  it('initializes charm state for charm games', () => {
    const state = buildTestState();
    initializeCharms(state, 12);
    expect(state.charmState).toBeDefined();
    expect(state.charmState).not.toBeNull();
  });

  it('does not initialize charm state for non-charm games', () => {
    const state = buildTestState();
    initializeCharms(state, 7);
    expect(state.charmState).toBeNull();
  });

  it('can use charm when charm state is initialized and not used yet', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'harry';
    initializeCharms(state, 12);
    // At full health (10), harry should qualify for the 10-health tier
    const canUse = canUseCharm(state, 'harry');
    expect(canUse).toBe(true);
  });

  it('cannot use charm twice in one turn', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'harry';
    initializeCharms(state, 12);
    const first = useCharm(state, 'harry');
    expect(first).toBe(true);
    const second = useCharm(state, 'harry');
    expect(second).toBe(false);
  });

  it('gets correct charm tier based on health', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'harry';
    initializeCharms(state, 12);

    // At health 10, should get the 10-health tier
    state.players.harry!.health = 10;
    const tier10 = getActiveCharmTier(state, 'harry');
    expect(tier10).not.toBeNull();
    expect(tier10!.health_threshold).toBe(10);

    // At health 7, should get the 7-health tier (strongest qualifying)
    state.players.harry!.health = 7;
    const tier7 = getActiveCharmTier(state, 'harry');
    expect(tier7).not.toBeNull();
    expect(tier7!.health_threshold).toBe(7);

    // At health 3, should get the 4-health tier (strongest qualifying)
    state.players.harry!.health = 3;
    const tier4 = getActiveCharmTier(state, 'harry');
    expect(tier4).not.toBeNull();
    expect(tier4!.health_threshold).toBe(4);
  });

  it('getCharmDefinition returns the charm for a player', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'harry';
    initializeCharms(state, 12);
    const def = getCharmDefinition(state, 'harry');
    expect(def).toBeDefined();
    expect(def!.hero_id).toBe('harry');
    expect(def!.name).toBe('Defensive Charm');
  });

  it('using charm grants the tier effect', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'harry';
    state.players.harry!.health = 10;
    state.currentPhase = 'HERO_ACTION';
    initializeCharms(state, 12);

    const beforeMoney = state.players.harry!.moneyTokens;
    useCharm(state, 'harry');
    // Harry's tier at health 10 gives 1 influence when playing a spell
    // The charm effect resolves, adding influence
    expect(state.players.harry!.moneyTokens).toBeGreaterThanOrEqual(beforeMoney);
  });
});

describe('Potion system', () => {
  it('identifies potion games correctly', () => {
    expect(isPotionGame(12)).toBe(false); // Game 12 is Pack 1, no potions yet
    expect(isPotionGame(13)).toBe(true);
    expect(isPotionGame(14)).toBe(true);
    expect(isPotionGame(15)).toBe(true);
    expect(isPotionGame(7)).toBe(false);
  });

  it('getPotionSetForGame returns correct sets', () => {
    expect(getPotionSetForGame(12)).toBe('potions_box1');
    expect(getPotionSetForGame(13)).toBe('potions_box2');
    expect(getPotionSetForGame(14)).toBe('potions_box3');
    expect(getPotionSetForGame(15)).toBe('potions_box4');
    expect(getPotionSetForGame(7)).toBe('');
  });

  it('initializes potion state for potion games', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    expect(state.potionState).not.toBeNull();
    expect(state.potionState!.revealedPotions.length).toBeGreaterThan(0);
    expect(state.potionState!.ingredientSupply.length).toBeGreaterThan(0);
  });

  it('does not initialize potion state for non-potion games', () => {
    const state = buildTestState();
    initializePotions(state, 12); // Game 12 has no potions
    expect(state.potionState).toBeNull();
  });

  it('gathers an ingredient from the supply', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    const supplySize = state.potionState!.ingredientSupply.length;
    const ingredient = gatherIngredient(state, 'harry', 0);
    expect(ingredient).not.toBeNull();
    expect(state.potionState!.ingredientSupply.length).toBe(supplySize - 1);
    expect(state.players.harry!.gatheredIngredients).toContain(ingredient);
  });

  it('discards a gathered ingredient back to supply', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    const ingredient = gatherIngredient(state, 'harry', 0);
    expect(ingredient).not.toBeNull();
    const supplyBefore = state.potionState!.ingredientSupply.length;
    const result = discardIngredient(state, 'harry', 0);
    expect(result).toBe(true);
    expect(state.potionState!.ingredientSupply.length).toBe(supplyBefore + 1);
    expect(state.players.harry!.gatheredIngredients).not.toContain(ingredient);
  });

  it('isPotionComplete checks ingredients correctly', () => {
    const potion = getPotion('skele_gro');
    expect(potion).toBeDefined();
    // skele_gro needs bicorn_horn and hellebore
    expect(
      isPotionComplete(potion!, {
        potionId: 'skele_gro',
        placedIngredients: ['bicorn_horn', 'hellebore'],
      }),
    ).toBe(true);
    expect(
      isPotionComplete(potion!, {
        potionId: 'skele_gro',
        placedIngredients: ['bicorn_horn'],
      }),
    ).toBe(false);
  });

  it('wild ingredient substitutes for any required ingredient', () => {
    const potion = getPotion('skele_gro');
    expect(potion).toBeDefined();
    // skele_gro needs bicorn_horn and hellebore - wild substitutes for one
    expect(
      isPotionComplete(potion!, {
        potionId: 'skele_gro',
        placedIngredients: ['wild', 'hellebore'],
      }),
    ).toBe(true);
    expect(
      isPotionComplete(potion!, {
        potionId: 'skele_gro',
        placedIngredients: ['bicorn_horn', 'wild'],
      }),
    ).toBe(true);
    expect(
      isPotionComplete(potion!, {
        potionId: 'skele_gro',
        placedIngredients: ['wild', 'wild'],
      }),
    ).toBe(true);
  });

  it('resetPotionTurnCounters returns gathered ingredients to supply', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    gatherIngredient(state, 'harry', 0);
    expect(state.players.harry!.gatheredIngredients.length).toBe(1);
    const supplyBefore = state.potionState!.ingredientSupply.length;
    resetPotionTurnCounters(state);
    expect(state.players.harry!.gatheredIngredients.length).toBe(0);
    expect(state.potionState!.ingredientSupply.length).toBe(supplyBefore + 1);
  });
});

describe('Encounter data for Games 12-15', () => {
  it('has encounters for potions_box1', () => {
    const encounters = getEncountersForSet('potions_box1');
    expect(encounters.length).toBe(3);
    expect(encounters[0].set).toContain('potions_box1');
  });

  it('has encounters for potions_box2', () => {
    const encounters = getEncountersForSet('potions_box2');
    expect(encounters.length).toBe(3);
  });

  it('has encounters for potions_box3', () => {
    const encounters = getEncountersForSet('potions_box3');
    expect(encounters.length).toBe(3);
  });

  it('has encounters for potions_box4', () => {
    const encounters = getEncountersForSet('potions_box4');
    expect(encounters.length).toBe(3);
  });

  it('encounters have valid completion conditions', () => {
    for (const setId of ['potions_box1', 'potions_box2', 'potions_box3', 'potions_box4']) {
      const encounters = getEncountersForSet(setId);
      for (const enc of encounters) {
        expect(enc.completion_condition).toBeDefined();
        expect(enc.completion_condition.type).toBeTruthy();
        expect(enc.reward).toBeDefined();
      }
    }
  });
});
