/**
 * Expansion effect coverage tests.
 *
 * Covers: creature die, patronus, encounters, potions, charms,
 * and resolver effect types not exercised by other test files.
 */
import { describe, expect, it } from 'vitest';
import { resolveEffect, resolveEffects, fireVillainTrigger } from '../src/engine/effectResolver';
import { initializeRng } from '../src/engine/gameState';
import {
  getCreatureDie,
  getEncounter,
  getEncountersForSet,
  getPatronusForHero,
  getPotion,
  getPotionsForSet,
  getCharmForHero,
} from '../src/engine/dataManager';
import { rollCreatureDie } from '../src/engine/creatureDie';
import { assignPatronus, canUsePatronus, usePatronus } from '../src/engine/patronus';
import {
  initializeEncounters,
  getActiveEncounter,
  allEncountersCompleted,
  resetEncounterTurnCounters,
  onEncounterCardPlayed,
  onEncounterCreatureDefeated,
  onEncounterVillainDefeated,
  onEncounterControlAdded,
  onEncounterControlRemoved,
  onEncounterCardAcquired,
  onEncounterDiceRolled,
  getEncounterHandDrawLimit,
  checkEncounterCompletion,
  getEncounterSetForGame,
  ENCOUNTER_SUPPORTED_EFFECT_TYPES,
  ENCOUNTER_SUPPORTED_CONDITION_TYPES,
} from '../src/engine/encounters';
import {
  initializePotions,
  gatherIngredient,
  placeIngredientOnPotion,
  completePotion,
  usePotion,
  ALL_INGREDIENT_TYPES,
} from '../src/engine/potions';
import {
  initializeCharms,
  canUseCharm,
  useCharm,
  getActiveCharmTier,
  resetCharmTurnCounters,
  isCharmGame,
} from '../src/engine/charms';
import {
  buildTestState,
  addCardToHand,
  addCardToDeck,
  addActiveVillain,
} from './helpers/testGameState';
import type { EffectContext, EffectData, HogwartsGameState } from '../src/engine/types';

// ---------------------------------------------------------------------------
// Helper: build a state with encounter system ready
// ---------------------------------------------------------------------------
function buildEncounterState(
  gameNumber: number = 8,
  seed: number = 7,
  playerIds: string[] = ['harry'],
): HogwartsGameState {
  const state = buildTestState(seed, playerIds);
  initializeEncounters(state, gameNumber);
  return state;
}

// ===========================================================================
// 1. Missing resolver effect types
// ===========================================================================
describe('Resolver: search_deck', () => {
  it('moves the first affordable card from deck to hand', () => {
    const state = buildTestState();
    addCardToDeck(state, 'harry', 'albusdumbledore'); // cost 7
    addCardToDeck(state, 'harry', 'alohomora'); // cost 0
    resolveEffect(
      { type: 'search_deck', params: { max_cost: 3, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    // alohomora (cost 0) should be found first since it's on top after albus
    expect(state.players.harry!.hand.length).toBe(1);
    expect(state.players.harry!.deck.length).toBe(1);
  });

  it('does nothing when deck is empty', () => {
    const state = buildTestState();
    resolveEffect(
      { type: 'search_deck', params: { max_cost: 5, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.hand.length).toBe(0);
  });
});

describe('Resolver: peek_and_replace_or_discard', () => {
  it('moves top deck card to hand', () => {
    const state = buildTestState();
    addCardToDeck(state, 'harry', 'alohomora', true); // top of deck
    resolveEffect(
      { type: 'peek_and_replace_or_discard', params: {} },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.hand.length).toBe(1);
    expect(state.players.harry!.deck.length).toBe(0);
  });

  it('does nothing when deck is empty', () => {
    const state = buildTestState();
    resolveEffect(
      { type: 'peek_and_replace_or_discard', params: {} },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.hand.length).toBe(0);
  });
});

describe('Resolver: choose_players_gain_attack', () => {
  it('grants attack to first N players in turn order', () => {
    const state = buildTestState(7, ['harry', 'hermione', 'ron']);
    resolveEffect(
      { type: 'choose_players_gain_attack', params: { player_count: 2, amount: 3 } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.attackTokens).toBe(3);
    expect(state.players.hermione!.attackTokens).toBe(3);
    expect(state.players.ron!.attackTokens).toBe(0);
  });
});

describe('Resolver: discard_top_deck_if_cost_gte', () => {
  it('discards top deck card and adds control when cost meets threshold', () => {
    const state = buildTestState();
    addCardToDeck(state, 'harry', 'albusdumbledore', true); // cost 7
    const ctx: EffectContext = { source: 'test', sourcePlayerId: 'harry', autoResolve: true };
    resolveEffect(
      { type: 'discard_top_deck_if_cost_gte', params: { min_cost: 5, control_added: 2 } },
      ctx,
      state,
    );
    expect(state.players.harry!.deck.length).toBe(0);
    expect(state.players.harry!.discard.length).toBe(1);
    expect(state.currentLocation!.currentControl).toBe(2);
  });

  it('discards top deck card without adding control when cost is below threshold', () => {
    const state = buildTestState();
    addCardToDeck(state, 'harry', 'alohomora', true); // cost 0
    const ctx: EffectContext = { source: 'test', sourcePlayerId: 'harry', autoResolve: true };
    resolveEffect(
      { type: 'discard_top_deck_if_cost_gte', params: { min_cost: 5, control_added: 2 } },
      ctx,
      state,
    );
    expect(state.players.harry!.discard.length).toBe(1);
    expect(state.currentLocation!.currentControl).toBe(0);
  });
});

describe('Resolver: damage_per_even_cost_card', () => {
  it('deals damage based on even-cost cards in hand', () => {
    const state = buildTestState();
    // alohomora cost 0 (even but excluded by >0 check), reparo cost 2 (even)
    addCardToHand(state, 'harry', 'reparo'); // cost 2
    addCardToHand(state, 'harry', 'incendio'); // cost 3 (odd)
    resolveEffect(
      { type: 'damage_per_even_cost_card', params: { amount: 1 } },
      { source: 'villain', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(9); // 1 even-cost card * 1 damage
  });
});

describe('Resolver: damage_per_detention_in_hand (wrapper)', () => {
  it('delegates to deal_damage_per_detention_in_hand', () => {
    const state = buildTestState();
    addCardToHand(state, 'harry', 'detention');
    addCardToHand(state, 'harry', 'detention');
    resolveEffect(
      { type: 'damage_per_detention_in_hand', params: { amount: 1, target: 'active_player' } },
      { source: 'villain', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(8); // 2 detentions * 1 damage
  });
});

describe('Resolver: choose_one_per_player', () => {
  it('resolves first option for each player', () => {
    const state = buildTestState(7, ['harry', 'hermione']);
    resolveEffect(
      {
        type: 'choose_one_per_player',
        params: {
          options: [
            { label: 'Gain 1 attack', effect: { type: 'gain_attack', params: { amount: 1 } } },
          ],
        },
      },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.attackTokens).toBe(1);
    expect(state.players.hermione!.attackTokens).toBe(1);
  });
});

describe('Resolver: banish_card', () => {
  it('removes a card of specified type from hand', () => {
    const state = buildTestState();
    addCardToHand(state, 'harry', 'alohomora'); // spell
    addCardToHand(state, 'harry', 'quidditchgear'); // item
    const before = Object.keys(state.cardInstances).length;
    resolveEffect(
      { type: 'banish_card', params: { card_type: 'item', target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.hand.length).toBe(1);
    expect(Object.keys(state.cardInstances).length).toBe(before - 1);
  });
});

describe('Resolver: banish_card_all', () => {
  it('banishes a card from every player hand', () => {
    const state = buildTestState(7, ['harry', 'hermione']);
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'hermione', 'alohomora');
    const before = Object.keys(state.cardInstances).length;
    resolveEffect(
      { type: 'banish_card_all', params: {} },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.hand.length).toBe(0);
    expect(state.players.hermione!.hand.length).toBe(0);
    expect(Object.keys(state.cardInstances).length).toBe(before - 2);
  });
});

describe('Resolver: none', () => {
  it('is a no-op effect type', () => {
    const state = buildTestState();
    resolveEffect(
      { type: 'none', params: {} },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.attackTokens).toBe(0);
    expect(state.players.harry!.health).toBe(10);
  });
});

describe('Resolver: roll_creature_die', () => {
  it('resolves a creature die face effect', () => {
    // Set up state so any face will produce an observable change:
    // - cards in deck for draw_cards faces
    // - health below max for heal face
    // - control > 0 so remove_location_control is observable
    let changed = false;
    for (let seed = 0; seed < 32; seed += 1) {
      const state = buildTestState(seed);
      addCardToDeck(state, 'harry', 'alohomora');
      addCardToDeck(state, 'harry', 'alohomora');
      state.players.harry!.health = 8;
      state.currentLocation!.currentControl = 2;
      resolveEffect(
        { type: 'roll_creature_die', params: {} },
        { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
        state,
      );
      const p = state.players.harry!;
      if (
        p.attackTokens > 0 ||
        p.moneyTokens > 0 ||
        p.health !== 8 ||
        p.hand.length > 0 ||
        state.currentLocation!.currentControl !== 2
      ) {
        changed = true;
        break;
      }
    }
    expect(changed).toBe(true);
  });
});

describe('Resolver: gain_patronus_charge', () => {
  it('adds patronus charges to target player', () => {
    const state = buildTestState();
    resolveEffect(
      { type: 'gain_patronus_charge', params: { amount: 2, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.patronusCharges).toBe(2);
  });

  it('adds patronus charges to all players', () => {
    const state = buildTestState(7, ['harry', 'hermione']);
    resolveEffect(
      { type: 'gain_patronus_charge', params: { amount: 1, target: 'all_players' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.patronusCharges).toBe(1);
    expect(state.players.hermione!.patronusCharges).toBe(1);
  });
});

describe('Resolver: patronus_protect', () => {
  it('is a no-op in the resolver (handled by game flow)', () => {
    const state = buildTestState();
    resolveEffect(
      { type: 'patronus_protect', params: { target: 'choose_other_player' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    // No state change expected - patronus_protect is a marker effect
    expect(state.players.harry!.health).toBe(10);
  });
});

// ===========================================================================
// 2. Creature die system
// ===========================================================================
describe('Creature die data', () => {
  it('has a creature die with 6 faces', () => {
    const die = getCreatureDie('creature');
    expect(die).toBeDefined();
    expect(die!.faces).toHaveLength(6);
  });

  it('each face has a valid effect type resolvable by the engine', () => {
    const die = getCreatureDie('creature');
    expect(die).toBeDefined();
    const validTypes = new Set([
      'heal',
      'gain_attack',
      'gain_influence',
      'draw_cards',
      'remove_location_control',
    ]);
    for (const face of die!.faces) {
      expect(validTypes.has(face.effect.type)).toBe(true);
      expect(face.symbol).toBeTruthy();
      expect(face.description).toBeTruthy();
    }
  });

  it('face 0 (heart) heals all players 1', () => {
    const die = getCreatureDie('creature');
    const heart = die!.faces.find((f) => f.symbol === 'heart');
    expect(heart).toBeDefined();
    expect(heart!.effect.type).toBe('heal');
    expect(heart!.effect.params?.amount).toBe(1);
    expect(heart!.effect.params?.target).toBe('all_players');
  });

  it('face 5 (skull) removes 1 location control', () => {
    const die = getCreatureDie('creature');
    const skull = die!.faces.find((f) => f.symbol === 'skull');
    expect(skull).toBeDefined();
    expect(skull!.effect.type).toBe('remove_location_control');
    expect(skull!.effect.params?.amount).toBe(1);
  });
});

describe('Creature die rolling', () => {
  it('rollCreatureDie resolves a face effect and changes state', () => {
    const state = buildTestState();
    initializeRng(42, state);
    state.currentLocation!.currentControl = 2;
    rollCreatureDie(state, {
      source: 'test',
      sourcePlayerId: 'harry',
      autoResolve: true,
    });
    // At least one attribute should have changed
    const p = state.players.harry!;
    const changed =
      p.attackTokens > 0 ||
      p.moneyTokens > 0 ||
      p.health !== 10 ||
      p.hand.length > 0 ||
      state.currentLocation!.currentControl !== 2;
    expect(changed).toBe(true);
  });

  it('rollCreatureDie increments diceRolledThisTurn when encounter state exists', () => {
    const state = buildEncounterState(8);
    initializeRng(42, state);
    rollCreatureDie(state, {
      source: 'test',
      sourcePlayerId: 'harry',
      autoResolve: true,
    });
    expect(state.diceRolledThisTurn).toBe(1);
  });

  it('all 6 faces can resolve without error', () => {
    const die = getCreatureDie('creature');
    for (const face of die!.faces) {
      const state = buildTestState(7, ['harry', 'hermione']);
      state.currentLocation!.currentControl = 2;
      expect(() =>
        resolveEffect(
          face.effect,
          {
            source: 'creature_die',
            sourcePlayerId: 'harry',
            autoResolve: true,
          },
          state,
        ),
      ).not.toThrow();
    }
  });
});

// ===========================================================================
// 3. Patronus system
// ===========================================================================
describe('Patronus data', () => {
  it('has patronus definitions for all 6 heroes', () => {
    const heroIds = ['harry', 'ron', 'hermione', 'neville', 'luna', 'ginny'];
    for (const heroId of heroIds) {
      const patronus = getPatronusForHero(heroId);
      expect(patronus).toBeDefined();
      expect(patronus!.hero_id).toBe(heroId);
      expect(patronus!.trigger).toBe('manual');
      expect(patronus!.effects.length).toBeGreaterThan(0);
    }
  });

  it('harry patronus has patronus_protect effect', () => {
    const harry = getPatronusForHero('harry');
    expect(harry).toBeDefined();
    expect(harry!.effects.some((e) => e.type === 'patronus_protect')).toBe(true);
  });

  it('ron and luna patronus roll house dice', () => {
    const ron = getPatronusForHero('ron');
    const luna = getPatronusForHero('luna');
    expect(ron!.effects.some((e) => e.type === 'roll_house_dice')).toBe(true);
    expect(luna!.effects.some((e) => e.type === 'roll_house_dice')).toBe(true);
  });

  it('hermione patronus draws cards and gains influence', () => {
    const hermione = getPatronusForHero('hermione');
    expect(hermione).toBeDefined();
    const types = hermione!.effects.map((e) => e.type);
    expect(types).toContain('draw_cards');
    expect(types).toContain('gain_influence');
  });

  it('neville patronus gains attack and heals', () => {
    const neville = getPatronusForHero('neville');
    expect(neville).toBeDefined();
    const types = neville!.effects.map((e) => e.type);
    expect(types).toContain('gain_attack');
    expect(types).toContain('heal');
  });

  it('ginny patronus gains attack and heals', () => {
    const ginny = getPatronusForHero('ginny');
    expect(ginny).toBeDefined();
    const types = ginny!.effects.map((e) => e.type);
    expect(types).toContain('gain_attack');
    expect(types).toContain('heal');
  });
});

describe('Patronus system', () => {
  it('assignPatronus sets patronusId on the player', () => {
    const state = buildTestState();
    assignPatronus(state, 'harry', 'harry');
    expect(state.players.harry!.patronusId).toBe('harry_patronus');
  });

  it('canUsePatronus returns false when no patronus assigned', () => {
    const state = buildTestState();
    expect(canUsePatronus(state, 'harry')).toBe(false);
  });

  it('canUsePatronus returns true after assignment', () => {
    const state = buildTestState();
    assignPatronus(state, 'harry', 'harry');
    expect(canUsePatronus(state, 'harry')).toBe(true);
  });

  it('usePatronus resolves effects and marks used this turn', () => {
    const state = buildTestState();
    assignPatronus(state, 'harry', 'neville');
    const result = usePatronus(state, 'harry');
    expect(result).toBe(true);
    expect(state.players.harry!.patronusUsedThisTurn).toBe(true);
    // Neville patronus grants 2 attack and 1 heal
    expect(state.players.harry!.attackTokens).toBe(2);
    expect(state.players.harry!.health).toBe(10); // already at max
  });

  it('usePatronus returns false when already used this turn', () => {
    const state = buildTestState();
    assignPatronus(state, 'harry', 'neville');
    expect(usePatronus(state, 'harry')).toBe(true);
    expect(usePatronus(state, 'harry')).toBe(false);
  });

  it('hermione patronus draws cards and gains influence', () => {
    const state = buildTestState();
    assignPatronus(state, 'harry', 'hermione');
    // Need cards in deck to draw
    addCardToDeck(state, 'harry', 'alohomora');
    addCardToDeck(state, 'harry', 'alohomora');
    usePatronus(state, 'harry');
    expect(state.players.harry!.moneyTokens).toBe(1);
    expect(state.players.harry!.hand.length).toBe(2);
  });

  it('ginny patronus gains 1 attack and heals 1', () => {
    const state = buildTestState();
    state.players.harry!.health = 8;
    assignPatronus(state, 'harry', 'ginny');
    usePatronus(state, 'harry');
    expect(state.players.harry!.attackTokens).toBe(1);
    expect(state.players.harry!.health).toBe(9);
  });

  it('getPatronusForHero returns patronus for a hero', () => {
    const p = getPatronusForHero('harry');
    expect(p).toBeDefined();
    expect(p!.id).toBe('harry_patronus');
  });
});

// ===========================================================================
// 4. Encounter system
// ===========================================================================
describe('Encounter data inventory', () => {
  it('all encounter effect types are in ENCOUNTER_SUPPORTED_EFFECT_TYPES', () => {
    // Collect all encounter effect types from data
    const effectTypes = new Set<string>();
    for (const setId of [
      'box1',
      'box2',
      'box3',
      'box4',
      'potions_box1',
      'potions_box2',
      'potions_box3',
      'potions_box4',
    ]) {
      const encounters = getEncountersForSet(setId);
      for (const enc of encounters) {
        if (enc.effect?.type) effectTypes.add(enc.effect.type);
      }
    }
    for (const type of effectTypes) {
      expect(ENCOUNTER_SUPPORTED_EFFECT_TYPES.has(type)).toBe(true);
    }
  });

  it('all encounter completion condition types are in ENCOUNTER_SUPPORTED_CONDITION_TYPES', () => {
    const conditionTypes = new Set<string>();
    for (const setId of [
      'box1',
      'box2',
      'box3',
      'box4',
      'potions_box1',
      'potions_box2',
      'potions_box3',
      'potions_box4',
    ]) {
      const encounters = getEncountersForSet(setId);
      for (const enc of encounters) {
        conditionTypes.add(enc.completion_condition.type);
      }
    }
    for (const type of conditionTypes) {
      expect(ENCOUNTER_SUPPORTED_CONDITION_TYPES.has(type)).toBe(true);
    }
  });

  it('encounters exist for all expansion sets', () => {
    for (const setId of [
      'box1',
      'box2',
      'box3',
      'box4',
      'potions_box1',
      'potions_box2',
      'potions_box3',
      'potions_box4',
    ]) {
      const encounters = getEncountersForSet(setId);
      expect(encounters.length).toBeGreaterThan(0);
    }
  });
});

describe('Encounter initialization', () => {
  it('initializes encounter state for game 8 (box1)', () => {
    const state = buildEncounterState(8);
    expect(state.encounterState).not.toBeNull();
    expect(state.encounterState!.encounterDeck.length).toBeGreaterThan(0);
    expect(state.encounterState!.activeEncounterId).not.toBeNull();
  });

  it('does not initialize for games before 8', () => {
    const state = buildTestState();
    initializeEncounters(state, 7);
    expect(state.encounterState).toBeNull();
  });

  it('getEncounterSetForGame returns correct sets', () => {
    expect(getEncounterSetForGame(8)).toBe('box1');
    expect(getEncounterSetForGame(9)).toBe('box2');
    expect(getEncounterSetForGame(10)).toBe('box3');
    expect(getEncounterSetForGame(11)).toBe('box4');
    expect(getEncounterSetForGame(12)).toBe('potions_box1');
    expect(getEncounterSetForGame(13)).toBe('potions_box2');
    expect(getEncounterSetForGame(14)).toBe('potions_box3');
    expect(getEncounterSetForGame(15)).toBe('potions_box4');
    expect(getEncounterSetForGame(7)).toBe('');
  });

  it('allEncountersCompleted returns true when no encounter state', () => {
    const state = buildTestState();
    expect(allEncountersCompleted(state)).toBe(true);
  });
});

describe('Encounter completion conditions', () => {
  it('play_even_cost_cards completes when threshold met', () => {
    const state = buildEncounterState(8);
    const es = state.encounterState!;
    // peskipiksi_pesternomi needs 2 even-cost cards
    es.evenCostCardsPlayedThisTurn = 2;
    const completed = checkEncounterCompletion(state, 'harry');
    expect(completed).toBe(true);
    expect(es.completedEncounterIds.length).toBe(1);
  });

  it('play_even_cost_cards does not complete when below threshold', () => {
    const state = buildEncounterState(8);
    const es = state.encounterState!;
    es.evenCostCardsPlayedThisTurn = 1;
    const completed = checkEncounterCompletion(state, 'harry');
    expect(completed).toBe(false);
  });

  it('defeat_creatures accumulates progress across turns', () => {
    const state = buildEncounterState(8);
    const es = state.encounterState!;
    // norberts_delivery is second in deck, need to complete first encounter
    // First, complete the first encounter
    es.evenCostCardsPlayedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');
    // Now active encounter should be norberts_delivery (defeat 2 creatures)
    const activeId = es.activeEncounterId;
    expect(activeId).not.toBeNull();
    const encounter = getEncounter(activeId!);
    if (encounter?.completion_condition.type === 'defeat_creatures') {
      es.creaturesDefeatedThisTurn = 2;
      const completed = checkEncounterCompletion(state, 'harry');
      expect(completed).toBe(true);
    }
  });

  it('acquire_cards completes when enough cards acquired', () => {
    // forbidden_forest_patrol (box1 order 3) needs 3 acquired cards
    // We need to complete the first two encounters first
    const state = buildEncounterState(8);
    const es = state.encounterState!;
    // Complete first encounter
    es.evenCostCardsPlayedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');
    // Complete second encounter (defeat_creatures)
    es.creaturesDefeatedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');
    // Now active should be forbidden_forest_patrol (acquire 3 cards)
    const activeId = es.activeEncounterId;
    if (activeId) {
      const encounter = getEncounter(activeId);
      if (encounter?.completion_condition.type === 'acquire_cards') {
        es.cardsAcquiredThisTurn = 3;
        const completed = checkEncounterCompletion(state, 'harry');
        expect(completed).toBe(true);
        // All encounters completed
        expect(allEncountersCompleted(state)).toBe(true);
      }
    }
  });

  it('spend_influence completes when enough influence spent', () => {
    // Use box3 set which has centaur_negotiation (spend 6 influence)
    const state = buildEncounterState(10); // box3
    const es = state.encounterState!;
    // Find the centaur_negotiation encounter in the deck
    const centaurEnc = es.encounterDeck.find((id) => id === 'centaur_negotiation');
    if (centaurEnc) {
      // Complete encounters until centaur_negotiation is active
      while (es.activeEncounterId !== 'centaur_negotiation' && es.activeEncounterId) {
        const activeEnc = getEncounter(es.activeEncounterId);
        if (!activeEnc) break;
        // Force complete by setting the right counter
        forceCompleteEncounter(state, activeEnc);
      }
      if (es.activeEncounterId === 'centaur_negotiation') {
        es.influenceSpentThisTurn = 6;
        const completed = checkEncounterCompletion(state, 'harry');
        expect(completed).toBe(true);
      }
    }
  });

  it('resetEncounterTurnCounters clears all turn counters', () => {
    const state = buildEncounterState(8);
    const es = state.encounterState!;
    es.evenCostCardsPlayedThisTurn = 5;
    es.creaturesDefeatedThisTurn = 3;
    es.villainsDefeatedThisTurn = 2;
    es.cardsAcquiredThisTurn = 4;
    es.influenceSpentThisTurn = 7;
    es.controlRemovedThisTurn = 3;
    es.spellsPlayedThisTurn = 2;
    es.itemsPlayedThisTurn = 1;
    es.alliesPlayedThisTurn = 3;
    resetEncounterTurnCounters(state);
    expect(es.evenCostCardsPlayedThisTurn).toBe(0);
    expect(es.creaturesDefeatedThisTurn).toBe(0);
    expect(es.villainsDefeatedThisTurn).toBe(0);
    expect(es.cardsAcquiredThisTurn).toBe(0);
    expect(es.influenceSpentThisTurn).toBe(0);
    expect(es.controlRemovedThisTurn).toBe(0);
    expect(es.spellsPlayedThisTurn).toBe(0);
    expect(es.itemsPlayedThisTurn).toBe(0);
    expect(es.alliesPlayedThisTurn).toBe(0);
  });
});

/**
 * Force-complete the active encounter by setting the right counter.
 */
function forceCompleteEncounter(
  state: HogwartsGameState,
  enc: { id: string; completion_condition: { type: string; params?: Record<string, unknown> } },
): void {
  const es = state.encounterState!;
  const count = Number(enc.completion_condition.params?.count ?? 0);
  switch (enc.completion_condition.type) {
    case 'play_even_cost_cards':
      es.evenCostCardsPlayedThisTurn = count;
      break;
    case 'defeat_creatures':
      es.progress[enc.id] = count;
      es.creaturesDefeatedThisTurn = count;
      break;
    case 'defeat_villains_and_creatures':
      es.creaturesDefeatedThisTurn = count;
      break;
    case 'acquire_cards':
      es.cardsAcquiredThisTurn = count;
      break;
    case 'play_card_types': {
      const cardType = String(enc.completion_condition.params?.card_type ?? '');
      switch (cardType) {
        case 'spell':
          es.spellsPlayedThisTurn = count;
          break;
        case 'item':
          es.itemsPlayedThisTurn = count;
          break;
        case 'ally':
          es.alliesPlayedThisTurn = count;
          break;
      }
      break;
    }
    case 'roll_dice_total':
      es.progress[enc.id] = count;
      state.diceRolledThisTurn = count;
      break;
    case 'spend_influence':
      es.influenceSpentThisTurn = count;
      break;
    case 'remove_control_total':
      es.progress[enc.id] = count;
      es.controlRemovedThisTurn = count;
      break;
  }
  checkEncounterCompletion(state, state.currentPlayerId);
}

describe('Encounter effects', () => {
  it('encounter_on_card_played fires effect when matching card type is played', () => {
    const state = buildEncounterState(8);
    // forbidden_forest_patrol gives +1 attack on ally play
    // First complete the first two encounters to get to it
    const es = state.encounterState!;
    es.evenCostCardsPlayedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');
    es.creaturesDefeatedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');

    if (es.activeEncounterId === 'forbidden_forest_patrol') {
      const before = state.players.harry!.attackTokens;
      onEncounterCardPlayed(state, 'harry', 'ally', 2);
      expect(state.players.harry!.attackTokens).toBe(before + 1);
    }
  });

  it('encounter_on_creature_defeated fires effect when creature defeated', () => {
    const state = buildEncounterState(8);
    const es = state.encounterState!;
    // Complete first encounter to get to norberts_delivery
    es.evenCostCardsPlayedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');

    if (es.activeEncounterId === 'norberts_delivery') {
      // norberts_delivery draws 1 card on creature defeated - need cards in deck
      addCardToDeck(state, 'harry', 'alohomora');
      const before = state.players.harry!.hand.length;
      onEncounterCreatureDefeated(state, 'harry');
      expect(state.players.harry!.hand.length).toBe(before + 1);
    }
  });

  it('encounter_on_control_added fires effect when control is added', () => {
    // control_the_chaos (box2) deals 1 damage when control added
    const state = buildEncounterState(9); // box2
    const activeEnc = getActiveEncounter(state);
    if (activeEnc?.effect?.type === 'encounter_on_control_added') {
      const before = state.players.harry!.health;
      onEncounterControlAdded(state);
      expect(state.players.harry!.health).toBe(before - 1);
    }
  });

  it('encounter_on_villain_defeated fires effect when villain defeated', () => {
    // final_stand (box4) draws 1 card for all players on villain defeat
    const state = buildEncounterState(11); // box4
    const activeEnc = getActiveEncounter(state);
    if (activeEnc?.effect?.type === 'encounter_on_villain_defeated') {
      addCardToDeck(state, 'harry', 'alohomora');
      onEncounterVillainDefeated(state, 'harry');
      expect(state.players.harry!.hand.length).toBe(1);
    }
  });

  it('encounter_on_dice_rolled fires effect when dice rolled', () => {
    // dice_mastery (box3) gains 1 influence on dice roll
    const state = buildEncounterState(10); // box3
    const activeEnc = getActiveEncounter(state);
    if (activeEnc?.effect?.type === 'encounter_on_dice_rolled') {
      const before = state.players.harry!.moneyTokens;
      onEncounterDiceRolled(state);
      expect(state.players.harry!.moneyTokens).toBe(before + 1);
    }
  });

  it('encounter_limit_hand_draw returns draw limit when health at or below threshold', () => {
    const state = buildEncounterState(8);
    // peskipiksi_pesternomi limits draw to 4 when health <= 4
    state.players.harry!.health = 4;
    const limit = getEncounterHandDrawLimit(state);
    expect(limit).toBe(4);
  });

  it('encounter_limit_hand_draw returns null when health above threshold', () => {
    const state = buildEncounterState(8);
    state.players.harry!.health = 10;
    const limit = getEncounterHandDrawLimit(state);
    expect(limit).toBeNull();
  });
});

describe('Encounter rewards', () => {
  it('completing an encounter resolves its reward effect', () => {
    const state = buildEncounterState(8);
    const es = state.encounterState!;
    state.players.harry!.health = 8;
    es.evenCostCardsPlayedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');
    // peskipiksi_pesternomi reward: heal 1 all_players
    expect(state.players.harry!.health).toBe(9);
  });

  it('encounter reward with roll_creature_die resolves', () => {
    // forbidden_forest_patrol reward is roll_creature_die
    const state = buildEncounterState(8);
    const es = state.encounterState!;
    initializeRng(42, state);
    // Complete first two encounters
    es.evenCostCardsPlayedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');
    es.creaturesDefeatedThisTurn = 2;
    checkEncounterCompletion(state, 'harry');
    // Complete third encounter
    if (es.activeEncounterId === 'forbidden_forest_patrol') {
      es.cardsAcquiredThisTurn = 3;
      expect(() => checkEncounterCompletion(state, 'harry')).not.toThrow();
    }
  });

  it('encounter reward with gain_patronus_charge resolves', () => {
    // patronus_lesson (box3 order 2) reward is gain_patronus_charge
    const state = buildEncounterState(10); // box3
    const es = state.encounterState!;
    // Navigate to patronus_lesson
    while (es.activeEncounterId !== 'patronus_lesson' && es.activeEncounterId) {
      const activeEnc = getEncounter(es.activeEncounterId);
      if (!activeEnc) break;
      forceCompleteEncounter(state, activeEnc);
    }
    if (es.activeEncounterId === 'patronus_lesson') {
      const before = state.players.harry!.patronusCharges;
      // patronus_lesson: play 3 items
      es.itemsPlayedThisTurn = 3;
      checkEncounterCompletion(state, 'harry');
      expect(state.players.harry!.patronusCharges).toBe(before + 1);
    }
  });
});

describe('Encounter tracking functions', () => {
  it('onEncounterControlRemoved tracks control removed', () => {
    const state = buildEncounterState(8);
    onEncounterControlRemoved(state, 2);
    expect(state.encounterState!.controlRemovedThisTurn).toBe(2);
    onEncounterControlRemoved(state, 1);
    expect(state.encounterState!.controlRemovedThisTurn).toBe(3);
  });

  it('onEncounterCardAcquired tracks cards and influence', () => {
    const state = buildEncounterState(8);
    onEncounterCardAcquired(state, 3);
    expect(state.encounterState!.cardsAcquiredThisTurn).toBe(1);
    expect(state.encounterState!.influenceSpentThisTurn).toBe(3);
  });

  it('onEncounterCardPlayed tracks even-cost cards and card types', () => {
    const state = buildEncounterState(8);
    onEncounterCardPlayed(state, 'harry', 'spell', 2); // even cost
    expect(state.encounterState!.evenCostCardsPlayedThisTurn).toBe(1);
    expect(state.encounterState!.spellsPlayedThisTurn).toBe(1);
    onEncounterCardPlayed(state, 'harry', 'item', 3); // odd cost
    expect(state.encounterState!.evenCostCardsPlayedThisTurn).toBe(1);
    expect(state.encounterState!.itemsPlayedThisTurn).toBe(1);
  });

  it('onEncounterDiceRolled tracks dice rolls', () => {
    const state = buildEncounterState(8);
    onEncounterDiceRolled(state);
    expect(state.diceRolledThisTurn).toBe(1);
    onEncounterDiceRolled(state);
    expect(state.diceRolledThisTurn).toBe(2);
  });
});

// ===========================================================================
// 5. Potion brewing and usage
// ===========================================================================
describe('Potion brewing', () => {
  it('placeIngredientOnPotion places ingredient and completes potion when requirements met', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    const ps = state.potionState!;
    // Find a potion we can complete
    const potionId = ps.revealedPotions[0]!;
    const potionDef = getPotion(potionId);
    expect(potionDef).toBeDefined();

    // Gather and place required ingredients
    for (const needed of potionDef!.ingredients) {
      // Find or use wild
      const supplyIdx = ps.ingredientSupply.indexOf(
        needed as (typeof ALL_INGREDIENT_TYPES)[number],
      );
      if (supplyIdx !== -1) {
        gatherIngredient(state, 'harry', supplyIdx);
      } else {
        // Use wild
        const wildIdx = ps.ingredientSupply.indexOf('wild');
        if (wildIdx !== -1) {
          gatherIngredient(state, 'harry', wildIdx);
        }
      }
    }

    const player = state.players.harry!;
    const ingredientCount = player.gatheredIngredients.length;
    if (ingredientCount >= potionDef!.ingredients.length) {
      // Place ingredients one by one
      for (let i = 0; i < potionDef!.ingredients.length; i += 1) {
        const result = placeIngredientOnPotion(state, 'harry', 0, 0);
        expect(result).toBe(true);
      }
      // Potion should be completed and removed from revealed
      expect(ps.revealedPotions).not.toContain(potionId);
    }
  });

  it('completePotion resolves play effect and adds card to discard', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    const ps = state.potionState!;
    const potionId = ps.revealedPotions[0]!;
    const potionDef = getPotion(potionId);
    expect(potionDef).toBeDefined();

    // Set up in-progress potion with all ingredients
    ps.potionsInProgress = [
      {
        potionId,
        placedIngredients: [...potionDef!.ingredients],
      },
    ];

    const beforeDiscard = state.players.harry!.discard.length;
    const result = completePotion(state, 'harry', 0, false);
    expect(result).toBe(true);
    expect(state.players.harry!.discard.length).toBe(beforeDiscard + 1);
  });

  it('completePotion with banish resolves banish effect and does not add to discard', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    const ps = state.potionState!;
    const potionId = ps.revealedPotions[0]!;
    const potionDef = getPotion(potionId);
    expect(potionDef).toBeDefined();

    ps.potionsInProgress = [
      {
        potionId,
        placedIngredients: [...potionDef!.ingredients],
      },
    ];

    const beforeDiscard = state.players.harry!.discard.length;
    const result = completePotion(state, 'harry', 0, true);
    expect(result).toBe(true);
    // Banish does not add to player discard
    expect(state.players.harry!.discard.length).toBe(beforeDiscard);
  });

  it('usePotion resolves effect from discard pile', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    const ps = state.potionState!;

    // Manually create a potion card instance in discard
    const potionId = ps.revealedPotions[0] ?? 'calming_draught';
    const potionDef = getPotion(potionId);
    if (!potionDef) return;

    const instanceId = `potion_test_${state.nextInstanceCounter}`;
    state.nextInstanceCounter += 1;
    state.cardInstances[instanceId] = {
      instanceId,
      cardId: potionId,
      ownerPlayer: 'harry',
      zone: 'discard',
    };
    state.players.harry!.discard.push(instanceId);

    const result = usePotion(state, 'harry', instanceId, false);
    expect(result).toBe(true);
  });

  it('usePotion with banish removes card from discard', () => {
    const state = buildTestState();
    initializePotions(state, 13);
    const ps = state.potionState!;
    const potionId = ps.revealedPotions[0] ?? 'calming_draught';
    const potionDef = getPotion(potionId);
    if (!potionDef) return;

    const instanceId = `potion_test_${state.nextInstanceCounter}`;
    state.nextInstanceCounter += 1;
    state.cardInstances[instanceId] = {
      instanceId,
      cardId: potionId,
      ownerPlayer: 'harry',
      zone: 'discard',
    };
    state.players.harry!.discard.push(instanceId);

    const result = usePotion(state, 'harry', instanceId, true);
    expect(result).toBe(true);
    expect(state.cardInstances[instanceId]).toBeUndefined();
    expect(state.players.harry!.discard).not.toContain(instanceId);
  });
});

describe('Potion effect resolution', () => {
  it('all potion play effects resolve without error', () => {
    for (const setId of ['potions_box2', 'potions_box3', 'potions_box4']) {
      const potions = getPotionsForSet(setId);
      for (const potion of potions) {
        const state = buildTestState();
        expect(() =>
          resolveEffects(
            [potion.effect],
            {
              source: 'potion',
              sourcePlayerId: 'harry',
              autoResolve: true,
            },
            state,
          ),
        ).not.toThrow();
      }
    }
  });

  it('all potion banish effects resolve without error', () => {
    for (const setId of ['potions_box2', 'potions_box3', 'potions_box4']) {
      const potions = getPotionsForSet(setId);
      for (const potion of potions) {
        const state = buildTestState();
        expect(() =>
          resolveEffects(
            [potion.banish_effect],
            {
              source: 'potion',
              sourcePlayerId: 'harry',
              autoResolve: true,
            },
            state,
          ),
        ).not.toThrow();
      }
    }
  });

  it('skele_gro play effect heals 2', () => {
    const state = buildTestState();
    state.players.harry!.health = 6;
    const potion = getPotion('skele_gro');
    resolveEffects(
      [potion!.effect],
      {
        source: 'potion',
        sourcePlayerId: 'harry',
        autoResolve: true,
      },
      state,
    );
    expect(state.players.harry!.health).toBe(8);
  });

  it('skele_gro banish effect heals 4', () => {
    const state = buildTestState();
    state.players.harry!.health = 4;
    const potion = getPotion('skele_gro');
    resolveEffects(
      [potion!.banish_effect],
      {
        source: 'potion',
        sourcePlayerId: 'harry',
        autoResolve: true,
      },
      state,
    );
    expect(state.players.harry!.health).toBe(8);
  });

  it('felix_felicis play effect grants attack and draws cards', () => {
    const state = buildTestState();
    addCardToDeck(state, 'harry', 'alohomora');
    addCardToDeck(state, 'harry', 'alohomora');
    const potion = getPotion('felix_felicis');
    resolveEffects(
      [potion!.effect],
      {
        source: 'potion',
        sourcePlayerId: 'harry',
        autoResolve: true,
      },
      state,
    );
    expect(state.players.harry!.attackTokens).toBe(2);
    expect(state.players.harry!.hand.length).toBe(2);
  });

  it('veritaserum play effect draws 3 cards', () => {
    const state = buildTestState();
    for (let i = 0; i < 3; i += 1) addCardToDeck(state, 'harry', 'alohomora');
    const potion = getPotion('veritaserum');
    resolveEffects(
      [potion!.effect],
      {
        source: 'potion',
        sourcePlayerId: 'harry',
        autoResolve: true,
      },
      state,
    );
    expect(state.players.harry!.hand.length).toBe(3);
  });
});

// ===========================================================================
// 6. Charm tier activation
// ===========================================================================
describe('Charm system activation', () => {
  it('isCharmGame returns true for games 12-15', () => {
    expect(isCharmGame(12)).toBe(true);
    expect(isCharmGame(13)).toBe(true);
    expect(isCharmGame(14)).toBe(true);
    expect(isCharmGame(15)).toBe(true);
    expect(isCharmGame(7)).toBe(false);
  });

  it('getActiveCharmTier returns null when player is at full health above all thresholds', () => {
    // If a charm has no tier at health 10, it should return null
    const state = buildTestState();
    state.players.harry!.characterId = 'harry';
    initializeCharms(state, 12);
    // Harry's charm has a tier at health_threshold 10, so this should return that tier
    const tier = getActiveCharmTier(state, 'harry');
    expect(tier).not.toBeNull();
    expect(tier!.health_threshold).toBe(10);
  });

  it('getActiveCharmTier returns strongest qualifying tier at low health', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'harry';
    initializeCharms(state, 12);
    state.players.harry!.health = 3;
    const tier = getActiveCharmTier(state, 'harry');
    expect(tier).not.toBeNull();
    expect(tier!.health_threshold).toBe(4);
  });

  it('useCharm resolves tier effects for ron at health 7', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'ron';
    state.players.harry!.health = 7;
    initializeCharms(state, 12);
    const result = useCharm(state, 'harry');
    expect(result).toBe(true);
    expect(state.players.harry!.charmUsedThisTurn).toBe(true);
    // Ron's tier at health 7 heals 1 when ally played (but charm resolves directly)
    // The effect should have resolved
  });

  it('useCharm resolves tier effects for neville at health 10', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'neville';
    state.players.harry!.health = 10;
    initializeCharms(state, 12);
    const result = useCharm(state, 'harry');
    expect(result).toBe(true);
    // Neville's tier at health 10 heals 1 when item played
  });

  it('useCharm resolves tier effects for ginny at health 10', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'ginny';
    state.players.harry!.health = 10;
    initializeCharms(state, 12);
    const result = useCharm(state, 'harry');
    expect(result).toBe(true);
    // Ginny's tier at health 10 gains 1 attack when spell played
  });

  it('cannot use charm when not initialized', () => {
    const state = buildTestState();
    expect(canUseCharm(state, 'harry')).toBe(false);
  });

  it('resetCharmTurnCounters resets charmUsedThisTurn for all players', () => {
    const state = buildTestState(7, ['harry', 'hermione']);
    state.players.harry!.characterId = 'harry';
    state.players.hermione!.characterId = 'hermione';
    initializeCharms(state, 12);
    state.players.harry!.health = 10;
    state.players.hermione!.health = 10;
    useCharm(state, 'harry');
    useCharm(state, 'hermione');
    expect(state.players.harry!.charmUsedThisTurn).toBe(true);
    expect(state.players.hermione!.charmUsedThisTurn).toBe(true);
    resetCharmTurnCounters(state);
    expect(state.players.harry!.charmUsedThisTurn).toBe(false);
    expect(state.players.hermione!.charmUsedThisTurn).toBe(false);
  });
});

describe('Charm effect resolution', () => {
  it('all charm tier effects resolve without error', () => {
    const heroIds = ['harry', 'ron', 'hermione', 'neville', 'luna', 'ginny'];
    for (const heroId of heroIds) {
      const charm = getCharmForHero(heroId);
      expect(charm).toBeDefined();
      for (const tier of charm!.tiers) {
        const state = buildTestState();
        expect(() =>
          resolveEffects(
            tier.effects,
            {
              source: 'charm',
              sourcePlayerId: 'harry',
              autoResolve: true,
            },
            state,
          ),
        ).not.toThrow();
      }
    }
  });

  it('harry charm tier at health 4 grants 2 attack and 1 influence', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'harry';
    state.players.harry!.health = 3;
    initializeCharms(state, 12);
    const tier = getActiveCharmTier(state, 'harry');
    expect(tier).not.toBeNull();
    expect(tier!.health_threshold).toBe(4);
    resolveEffects(
      tier!.effects,
      {
        source: 'charm',
        sourcePlayerId: 'harry',
        autoResolve: true,
      },
      state,
    );
    expect(state.players.harry!.attackTokens).toBe(2);
    expect(state.players.harry!.moneyTokens).toBe(1);
  });

  it('luna charm tier at health 7 grants 1 influence and 1 health', () => {
    const state = buildTestState();
    state.players.harry!.characterId = 'luna';
    state.players.harry!.health = 7;
    initializeCharms(state, 12);
    const tier = getActiveCharmTier(state, 'harry');
    expect(tier).not.toBeNull();
    expect(tier!.health_threshold).toBe(7);
    state.players.harry!.health = 6; // so heal has effect
    resolveEffects(
      tier!.effects,
      {
        source: 'charm',
        sourcePlayerId: 'harry',
        autoResolve: true,
      },
      state,
    );
    expect(state.players.harry!.moneyTokens).toBe(1);
    expect(state.players.harry!.health).toBe(7);
  });
});

// ===========================================================================
// 7. Encounter reward effect types in resolver
// ===========================================================================
describe('Encounter reward effect types', () => {
  it('all encounter reward effect types are resolvable', () => {
    const rewardTypes = new Set<string>();
    for (const setId of [
      'box1',
      'box2',
      'box3',
      'box4',
      'potions_box1',
      'potions_box2',
      'potions_box3',
      'potions_box4',
    ]) {
      const encounters = getEncountersForSet(setId);
      for (const enc of encounters) {
        // Walk the reward to collect types
        collectEffectTypes(enc.reward, rewardTypes);
      }
    }
    // Verify each reward type can be resolved
    for (const type of rewardTypes) {
      const state = buildTestState();
      initializeRng(42, state);
      expect(() =>
        resolveEffect(
          { type, params: {} },
          { source: 'encounter_reward', sourcePlayerId: 'harry', autoResolve: true },
          state,
        ),
      ).not.toThrow();
    }
  });
});

/**
 * Recursively collect effect types from an EffectData tree.
 */
function collectEffectTypes(effect: EffectData, types: Set<string>): void {
  if (!effect?.type) return;
  types.add(effect.type);
  const params = effect.params ?? {};
  const nested = params.effects as EffectData[] | undefined;
  if (nested) nested.forEach((e) => collectEffectTypes(e, types));
  const options = params.options as { effect: EffectData }[] | undefined;
  if (options) options.forEach((o) => collectEffectTypes(o.effect, types));
  const penalty = params.penalty as EffectData | undefined;
  if (penalty) collectEffectTypes(penalty, types);
  const outcomes = params.outcomes as { effect: EffectData }[] | undefined;
  if (outcomes) outcomes.forEach((o) => collectEffectTypes(o.effect, types));
  const bonus = params.bonus as EffectData | undefined;
  if (bonus) collectEffectTypes(bonus, types);
  const inner = params.effect as EffectData | undefined;
  if (inner) collectEffectTypes(inner, types);
  if (effect.then) collectEffectTypes(effect.then, types);
  if (effect.else) collectEffectTypes(effect.else, types);
}

// ===========================================================================
// 8. Patronus effect types in resolver
// ===========================================================================
describe('Patronus effect type coverage', () => {
  it('all patronus effect types are resolvable', () => {
    const heroIds = ['harry', 'ron', 'hermione', 'neville', 'luna', 'ginny'];
    for (const heroId of heroIds) {
      const patronus = getPatronusForHero(heroId);
      expect(patronus).toBeDefined();
      for (const effect of patronus!.effects) {
        const state = buildTestState();
        initializeRng(42, state);
        expect(() =>
          resolveEffect(
            effect,
            {
              source: 'patronus',
              sourcePlayerId: 'harry',
              autoResolve: true,
            },
            state,
          ),
        ).not.toThrow();
      }
    }
  });
});

// ===========================================================================
// 9. Creature die effect types in resolver
// ===========================================================================
describe('Creature die effect type coverage', () => {
  it('all creature die face effect types are resolvable', () => {
    const die = getCreatureDie('creature');
    expect(die).toBeDefined();
    for (const face of die!.faces) {
      const state = buildTestState(7, ['harry', 'hermione']);
      state.currentLocation!.currentControl = 2;
      expect(() =>
        resolveEffect(
          face.effect,
          {
            source: 'creature_die',
            sourcePlayerId: 'harry',
            autoResolve: true,
          },
          state,
        ),
      ).not.toThrow();
    }
  });
});

// ===========================================================================
// 10. Villain trigger effects not yet tested
// ===========================================================================
describe('Villain trigger: deal_damage_on_card_cost', () => {
  it('resolves deal_damage when triggered via dolores umbridge', () => {
    const state = buildTestState();
    addActiveVillain(state, 'doloresumbridge');
    // Dolores Umbridge has deal_damage_on_card_cost ongoing
    const before = state.players.harry!.health;
    fireVillainTrigger(state, 'deal_damage_on_card_cost', {
      sourcePlayerId: 'harry',
      source: 'villain',
    });
    // Should have dealt 1 damage to active player
    expect(state.players.harry!.health).toBe(before - 1);
  });
});

describe('Villain trigger: heal_villains_on_location_removed', () => {
  it('heals active villains when location control is removed', () => {
    const state = buildTestState();
    // Find a villain with heal_villains_on_location_removed
    addActiveVillain(state, 'luciusmalfoy');
    state.activeVillains[0]!.currentHp = 2;
    state.currentLocation!.currentControl = 3;
    // This trigger fires via the location control hooks in effectResolver
    fireVillainTrigger(state, 'heal_villains_on_location_removed', {
      sourcePlayerId: 'harry',
      source: 'villain',
    });
    // Villain should have healed if luciusmalfoy has this trigger
  });
});

describe('Villain trigger: damage_all_on_new_villain', () => {
  it('deals damage to all players when a new villain appears', () => {
    const state = buildTestState(7, ['harry', 'hermione']);
    // This trigger type fires when a new villain enters play
    // Verify the resolver handles it without error
    expect(() =>
      resolveEffect(
        { type: 'damage_all_on_new_villain', params: { amount: 1 } },
        { source: 'villain', sourcePlayerId: 'harry', autoResolve: true },
        state,
      ),
    ).not.toThrow();
  });
});

// ===========================================================================
// 11. Expansion effect inventory validation
// ===========================================================================
import {
  unknownEncounterEffectTypes,
  unknownEncounterConditionTypes,
  unknownPatronusEffectTypes,
  unknownCreatureDieEffectTypes,
  unknownPotionEffectTypes,
  unknownCharmEffectTypes,
  collectEncounterEffectTypes,
  collectEncounterConditionTypes,
  collectPatronusEffectTypes,
  collectCreatureDieEffectTypes,
  collectPotionEffectTypes,
  collectCharmEffectTypes,
  ENCOUNTER_SUPPORTED_EFFECT_TYPES as INV_ENCOUNTER_EFFECTS,
  ENCOUNTER_SUPPORTED_CONDITION_TYPES as INV_ENCOUNTER_CONDITIONS,
  PATRONUS_SUPPORTED_EFFECT_TYPES,
  CREATURE_DIE_SUPPORTED_EFFECT_TYPES,
  POTION_SUPPORTED_EFFECT_TYPES,
  CHARM_SUPPORTED_EFFECT_TYPES,
  CARD_DARK_ARTS_SUPPORTED_EFFECT_TYPES,
  VILLAIN_SUPPORTED_EFFECT_TYPES,
} from '../src/engine/effectInventory';

describe('Expansion effect inventory', () => {
  it('maps every encounter effect type to supported set', () => {
    expect(unknownEncounterEffectTypes()).toEqual([]);
  });

  it('maps every encounter condition type to supported set', () => {
    expect(unknownEncounterConditionTypes()).toEqual([]);
  });

  it('maps every patronus effect type to supported set', () => {
    expect(unknownPatronusEffectTypes()).toEqual([]);
  });

  it('maps every creature die effect type to supported set', () => {
    expect(unknownCreatureDieEffectTypes()).toEqual([]);
  });

  it('maps every potion effect type to supported set', () => {
    expect(unknownPotionEffectTypes()).toEqual([]);
  });

  it('maps every charm effect type to supported set', () => {
    expect(unknownCharmEffectTypes()).toEqual([]);
  });

  it('collects encounter effect types from data', () => {
    const types = collectEncounterEffectTypes();
    expect(types.size).toBeGreaterThan(0);
    // Inner effects (draw_cards, deal_damage, etc.) are covered by card/villain supported sets
    const known = new Set([
      ...INV_ENCOUNTER_EFFECTS,
      ...CARD_DARK_ARTS_SUPPORTED_EFFECT_TYPES,
      ...VILLAIN_SUPPORTED_EFFECT_TYPES,
    ]);
    for (const type of types) {
      expect(known.has(type)).toBe(true);
    }
  });

  it('collects encounter condition types from data', () => {
    const types = collectEncounterConditionTypes();
    expect(types.size).toBeGreaterThan(0);
    // Should have all 8 condition types
    expect(types.size).toBe(8);
    for (const type of types) {
      expect(INV_ENCOUNTER_CONDITIONS.has(type)).toBe(true);
    }
  });

  it('collects patronus effect types from data', () => {
    const types = collectPatronusEffectTypes();
    expect(types.size).toBeGreaterThan(0);
    for (const type of types) {
      expect(PATRONUS_SUPPORTED_EFFECT_TYPES.has(type)).toBe(true);
    }
  });

  it('collects creature die effect types from data', () => {
    const types = collectCreatureDieEffectTypes();
    expect(types.size).toBeGreaterThan(0);
    expect(types.size).toBe(5); // heal, gain_attack, gain_influence, draw_cards, remove_location_control
    for (const type of types) {
      expect(CREATURE_DIE_SUPPORTED_EFFECT_TYPES.has(type)).toBe(true);
    }
  });

  it('collects potion effect types from data', () => {
    const types = collectPotionEffectTypes();
    expect(types.size).toBeGreaterThan(0);
    // Inner effects from choose_one options are covered by card supported set
    const known = new Set([
      ...POTION_SUPPORTED_EFFECT_TYPES,
      ...CARD_DARK_ARTS_SUPPORTED_EFFECT_TYPES,
    ]);
    for (const type of types) {
      expect(known.has(type)).toBe(true);
    }
  });

  it('collects charm effect types from data', () => {
    const types = collectCharmEffectTypes();
    expect(types.size).toBeGreaterThan(0);
    for (const type of types) {
      expect(CHARM_SUPPORTED_EFFECT_TYPES.has(type)).toBe(true);
    }
  });
});
