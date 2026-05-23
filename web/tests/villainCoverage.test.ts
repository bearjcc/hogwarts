import { describe, expect, it } from 'vitest';
import {
  collectVillainDeathEffectTypes,
  collectVillainOngoingEffectTypes,
  unknownVillainEffectTypes,
  VILLAIN_SUPPORTED_EFFECT_TYPES,
} from '../src/engine/effectInventory';
import {
  addLocationControl,
  drawCardForPlayer,
  removeLocationControl,
} from '../src/engine/gameState';
import { resolveEffect, fireVillainTrigger } from '../src/engine/effectResolver';
import { startTurn } from '../src/engine/turnLogic';
import {
  addActiveVillain,
  addCardToDeck,
  addCardToDiscard,
  addCardToHand,
  buildTestState,
  resolveVillainDeath,
  resolveVillainOngoing,
} from './helpers/testGameState';

describe('Villain effect inventory', () => {
  it('maps every declared villain ongoing/death effect type to supported or explicit unsupported', () => {
    expect(unknownVillainEffectTypes()).toEqual([]);
  });

  it('lists villain effect types found in data', () => {
    const found = new Set([
      ...collectVillainOngoingEffectTypes(),
      ...collectVillainDeathEffectTypes(),
    ]);
    expect(found.size).toBeGreaterThan(0);
    for (const type of found) {
      expect(VILLAIN_SUPPORTED_EFFECT_TYPES.has(type)).toBe(true);
    }
  });
});

describe('Villain ongoing effect families', () => {
  it('deal_damage ongoing damages active hero at villain phase', () => {
    const state = buildTestState();
    addActiveVillain(state, 'quirrell');
    state.currentPhase = 'VILLAIN_PHASE';
    resolveVillainOngoing(state, 'quirrell');
    expect(state.players.harry!.health).toBe(9);
  });

  it('deal_damage_on_location_control_added triggers when control is added', () => {
    const state = buildTestState();
    addActiveVillain(state, 'dracomalfoy');
    addLocationControl(state, 1);
    expect(state.players.harry!.health).toBe(8);
  });

  it('deal_damage_on_discard triggers when a card is discarded', () => {
    const state = buildTestState();
    addActiveVillain(state, 'crabbeandgoyle');
    addCardToHand(state, 'harry', 'alohomora');
    resolveEffect(
      { type: 'discard_cards', params: { amount: 1, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(9);
  });

  it('per_ally_choose_penalty applies once per ally in hand', () => {
    const state = buildTestState();
    addCardToHand(state, 'harry', 'hedwig');
    addCardToHand(state, 'harry', 'oliverwood');
    resolveEffect(
      {
        type: 'per_ally_choose_penalty',
        params: {
          options: [
            { label: 'Lose 2 Health', effect: { type: 'deal_damage', params: { amount: 2, target: 'active_player' } } },
          ],
        },
      },
      { source: 'villain', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(6);
  });

  it('per_item_choose_penalty applies once per item in hand', () => {
    const state = buildTestState();
    addCardToHand(state, 'harry', 'quidditchgear');
    addCardToHand(state, 'harry', 'firebolt');
    resolveEffect(
      {
        type: 'per_item_choose_penalty',
        params: {
          options: [
            { label: 'Lose 1 Health', effect: { type: 'deal_damage', params: { amount: 1, target: 'active_player' } } },
          ],
        },
      },
      { source: 'villain', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(8);
  });

  it('discard_top_deck_if_cost_gte discards and may add location control', () => {
    const state = buildTestState();
    addCardToDeck(state, 'harry', 'reparo', true);
    resolveEffect(
      { type: 'discard_top_deck_if_cost_gte', params: { min_cost: 1, control_added: 1 } },
      { source: 'villain', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.deck.length).toBe(0);
    expect(state.currentLocation!.currentControl).toBe(1);
  });

  it('damage_per_even_cost_card scales with even-cost cards in hand', () => {
    const state = buildTestState();
    addCardToHand(state, 'harry', 'wingardiumleviosa');
    addCardToHand(state, 'harry', 'essenceofdittany');
    resolveEffect(
      { type: 'damage_per_even_cost_card', params: { amount: 2, target: 'active_player' } },
      { source: 'villain', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(6);
  });

  it('prevent_extra_draw blocks non-cleanup draws while basilisk is active', () => {
    const state = buildTestState();
    addActiveVillain(state, 'basilisk');
    addCardToDeck(state, 'harry', 'alohomora');
    state.currentPhase = 'HERO_ACTION';
    expect(drawCardForPlayer(state, 'harry')).toBe('');
    state.currentPhase = 'CLEANUP';
    expect(drawCardForPlayer(state, 'harry')).not.toBe('');
  });

  it('prevent_all_healing blocks heals while fenrir is active', () => {
    const state = buildTestState();
    addActiveVillain(state, 'fenrirgreyback');
    resolveEffect(
      { type: 'heal', params: { amount: 3, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(10);
  });

  it('prevent_location_removal blocks remove_location_control while barty is active', () => {
    const state = buildTestState();
    state.currentLocation!.currentControl = 3;
    addActiveVillain(state, 'bartycrouchjr');
    removeLocationControl(state, 1);
    expect(state.currentLocation!.currentControl).toBe(3);
  });

  it('heal_villains_on_location_removed triggers when control is removed', () => {
    const state = buildTestState();
    state.currentLocation!.currentControl = 3;
    addActiveVillain(state, 'luciusmalfoy', 6);
    state.activeVillains[0]!.currentHp = 4;
    removeLocationControl(state, 1);
    expect(state.activeVillains[0]!.currentHp).toBe(5);
  });

  it('damage_all_on_new_villain damages all players', () => {
    const state = buildTestState(7, ['harry', 'hermione']);
    addActiveVillain(state, 'deatheater');
    fireVillainTrigger(state, 'damage_all_on_new_villain', {
      sourcePlayerId: 'harry',
      source: 'villain',
    });
    expect(state.players.harry!.health).toBe(9);
    expect(state.players.hermione!.health).toBe(9);
  });

  it('startTurn skips passive-only ongoing effects at villain phase', () => {
    const state = buildTestState();
    addActiveVillain(state, 'dracomalfoy');
    state.darkArtsDeck = [];
    state.currentPhase = 'DARK_ARTS';
    startTurn(state);
    expect(state.players.harry!.health).toBe(10);
  });
});

describe('Villain death effect families', () => {
  it('remove_location_control death reward removes control', () => {
    const state = buildTestState();
    state.currentLocation!.currentControl = 3;
    resolveVillainDeath(state, 'dracomalfoy');
    expect(state.currentLocation!.currentControl).toBe(2);
  });

  it('choose_one_per_player applies first option for each player', () => {
    const state = buildTestState(7, ['harry', 'hermione']);
    resolveVillainDeath(state, 'tomriddle');
    expect(state.players.harry!.health).toBe(10);
    expect(state.players.hermione!.health).toBe(10);
  });

  it('search_discard_for_type death reward moves card to hand', () => {
    const state = buildTestState();
    addCardToDiscard(state, 'harry', 'quidditchgear');
    resolveVillainDeath(state, 'bellatrixlestrange');
    expect(state.players.harry!.hand.length).toBe(1);
  });

  it('banish_card death reward removes a card from hand', () => {
    const state = buildTestState();
    addCardToHand(state, 'harry', 'quidditchgear');
    const before = Object.keys(state.cardInstances).length;
    resolveVillainDeath(state, 'troll');
    expect(state.players.harry!.hand.length).toBe(0);
    expect(Object.keys(state.cardInstances).length).toBeLessThan(before);
  });

  it('banish_card_all removes one card per player', () => {
    const state = buildTestState(7, ['harry', 'hermione']);
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'hermione', 'reparo');
    resolveVillainDeath(state, 'norbert');
    expect(state.players.harry!.hand.length).toBe(0);
    expect(state.players.hermione!.hand.length).toBe(0);
  });

  it('none death effect is a no-op', () => {
    const state = buildTestState();
    state.currentLocation!.currentControl = 2;
    resolveVillainDeath(state, 'voldemort');
    expect(state.currentLocation!.currentControl).toBe(2);
  });
});

describe('Data-backed villain smoke', () => {
  it('every villain ongoing effect resolves without throwing', () => {
    const ids = ['quirrell', 'tomriddle', 'cornishpixies', 'norbert', 'bellatrixlestrange'];
    for (const villainId of ids) {
      const state = buildTestState();
      addActiveVillain(state, villainId);
      expect(() => resolveVillainOngoing(state, villainId)).not.toThrow();
    }
  });

  it('every villain death effect resolves without throwing', () => {
    const ids = ['quirrell', 'dementor', 'voldemort', 'fluffy', 'peterpettigrew'];
    for (const villainId of ids) {
      const state = buildTestState();
      expect(() => resolveVillainDeath(state, villainId)).not.toThrow();
    }
  });
});
