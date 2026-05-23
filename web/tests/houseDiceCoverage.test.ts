import { describe, expect, it } from 'vitest';
import { getHouseDiceIds } from '../src/engine/dataManager';
import { initializeRng } from '../src/engine/gameState';
import { resolveEffect } from '../src/engine/effectResolver';
import {
  collectHouseDiceFaceEffectTypes,
  unknownHouseDiceFaceEffectTypes,
} from '../src/engine/effectInventory';
import houseDice from '@data/heroes/house_dice.json';
import { buildTestState, addCardToDeck } from './helpers/testGameState';

describe('House dice inventory', () => {
  it('maps every house dice face effect type to supported types', () => {
    expect(unknownHouseDiceFaceEffectTypes()).toEqual([]);
  });

  it('lists face effect types for all four house dice', () => {
    expect(collectHouseDiceFaceEffectTypes().size).toBeGreaterThan(0);
    expect(getHouseDiceIds()).toHaveLength(4);
  });

  it('each house die declares six weighted faces', () => {
    for (const dice of Object.values(houseDice)) {
      expect(dice.faces).toHaveLength(6);
    }
  });
});

describe('House dice families', () => {
  for (const house of ['gryffindor', 'ravenclaw', 'slytherin', 'hufflepuff'] as const) {
    it(`${house} roll resolves without throwing`, () => {
      const state = buildTestState(3);
      initializeRng(11, state);
      expect(() =>
        resolveEffect(
          { type: 'roll_house_dice', params: { house } },
          { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
          state,
        ),
      ).not.toThrow();
    });
  }

  it('seeded gryffindor roll changes player resources when decks are stocked', () => {
    let changed = false;
    for (let seed = 0; seed < 24; seed += 1) {
      const state = buildTestState(seed, ['harry', 'ron']);
      addCardToDeck(state, 'harry', 'alohomora');
      addCardToDeck(state, 'ron', 'alohomora');
      initializeRng(seed, state);
      const before = { ...state.players.harry!, hand: [...state.players.harry!.hand] };
      resolveEffect(
        { type: 'roll_house_dice', params: { house: 'gryffindor' } },
        { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
        state,
      );
      const after = state.players.harry!;
      if (
        after.moneyTokens !== before.moneyTokens
        || after.attackTokens !== before.attackTokens
        || after.health !== before.health
        || after.hand.length !== before.hand.length
      ) {
        changed = true;
        break;
      }
    }
    expect(changed).toBe(true);
  });
});
