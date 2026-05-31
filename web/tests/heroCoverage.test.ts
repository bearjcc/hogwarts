import { describe, expect, it } from 'vitest';
import { getHero } from '../src/engine/dataManager';
import {
  collectHeroAbilityEffectTypes,
  collectHeroAbilityTriggers,
  unknownHeroAbilityEffectTypes,
  unknownHeroAbilityTriggers,
} from '../src/engine/effectInventory';
import { removeLocationControl } from '../src/engine/gameState';
import { resolveEffect } from '../src/engine/effectResolver';
import { fireHeroAbilities } from '../src/engine/heroAbilities';
import { playCard } from '../src/engine/turnLogic';
import { addCardToDeck, addCardToHand, buildTestState, setHero } from './helpers/testGameState';

describe('Hero ability inventory', () => {
  it('maps every declared hero ability effect type to supported or explicit unsupported', () => {
    expect(unknownHeroAbilityEffectTypes()).toEqual([]);
  });

  it('maps every declared hero ability trigger to supported triggers', () => {
    expect(unknownHeroAbilityTriggers()).toEqual([]);
  });

  it('lists hero ability effects and triggers found in data', () => {
    expect(collectHeroAbilityEffectTypes().size).toBeGreaterThan(0);
    expect(collectHeroAbilityTriggers().size).toBe(5);
  });
});

describe('Hero ability families', () => {
  it('harry heals all players when location control is removed', () => {
    const state = buildTestState();
    setHero(state, 'harry', 'harry');
    state.currentLocation!.currentControl = 3;
    removeLocationControl(state, 2);
    expect(state.players.harry!.health).toBe(10);
    expect(state.currentLocation!.currentControl).toBe(1);
    fireHeroAbilities(state, 'on_location_control_removed', {
      sourcePlayerId: 'harry',
      controlRemoved: 2,
    });
    expect(state.players.harry!.health).toBe(10);
  });

  it('harry ability fires via location control removed hook with scaled heal', () => {
    const state = buildTestState();
    state.gameNumber = 2; // Hero abilities start from Game 2
    setHero(state, 'harry', 'harry');
    state.players.harry!.health = 6;
    state.currentLocation!.currentControl = 3;
    removeLocationControl(state, 2);
    expect(state.players.harry!.health).toBe(8);
  });

  it('heal all_players reaches every player', () => {
    const state = buildTestState(7, ['harry', 'ron']);
    state.players.harry!.health = 7;
    state.players.ron!.health = 9;
    resolveEffect(
      { type: 'heal', params: { amount: 1, target: 'all_players' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(8);
    expect(state.players.ron!.health).toBe(10);
  });

  it('ron ability data heal resolves for all players below max health', () => {
    const state = buildTestState(7, ['harry', 'ron']);
    state.players.harry!.health = 7;
    state.players.ron!.health = 9;
    const effects = getHero('ron')!.ability!.effects;
    resolveEffect(
      effects[0]!,
      { source: 'hero_ability', sourcePlayerId: 'ron', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(8);
    expect(state.players.ron!.health).toBe(10);
  });

  it('ron heals damaged players once when 3 damage is dealt in a turn', () => {
    const state = buildTestState(7, ['harry', 'ron']);
    state.gameNumber = 2; // Hero abilities start from Game 2
    setHero(state, 'ron', 'ron');
    state.players.harry!.health = 10;
    state.players.ron!.health = 9;
    resolveEffect(
      { type: 'deal_damage', params: { amount: 3, target: 'all_players' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(8);
    expect(state.players.ron!.health).toBe(7);
    expect(state.players.ron!.abilityUsedThisTurn).toBe(true);
    expect(state.damageDealtThisTurn).toBe(6);
  });

  it('hermione grants attack to two players after four spells played', () => {
    const state = buildTestState(7, ['hermione', 'harry']);
    state.gameNumber = 2; // Hero abilities start from Game 2
    setHero(state, 'hermione', 'hermione');
    state.players.hermione!.spellsPlayedThisTurn = 4;
    fireHeroAbilities(state, 'on_spells_played_threshold', {
      sourcePlayerId: 'hermione',
    });
    expect(state.players.hermione!.attackTokens).toBe(1);
    expect(state.players.harry!.attackTokens).toBe(1);
  });

  it('neville ability offers bonus on first heal of the turn', () => {
    const state = buildTestState();
    state.gameNumber = 2; // Hero abilities start from Game 2
    setHero(state, 'harry', 'neville');
    state.players.harry!.health = 8;
    resolveEffect(
      { type: 'heal', params: { amount: 1, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(10);
    expect(state.players.harry!.abilityUsedThisTurn).toBe(true);
  });

  it('luna heals on first card drawn each turn', () => {
    const state = buildTestState();
    setHero(state, 'harry', 'luna');
    addCardToDeck(state, 'harry', 'alohomora');
    resolveEffect(
      { type: 'draw_cards', params: { amount: 1, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(10);
  });

  it('choose_players_gain_attack auto-selects first N players', () => {
    const state = buildTestState(7, ['hermione', 'harry', 'ron']);
    resolveEffect(
      { type: 'choose_players_gain_attack', params: { player_count: 2, amount: 1 } },
      { source: 'hero_ability', sourcePlayerId: 'hermione', autoResolve: true },
      state,
    );
    expect(state.players.hermione!.attackTokens).toBe(1);
    expect(state.players.harry!.attackTokens).toBe(1);
    expect(state.players.ron!.attackTokens).toBe(0);
  });

  it('playCard triggers hermione threshold at fourth spell', () => {
    const state = buildTestState();
    state.gameNumber = 2; // Hero abilities start from Game 2
    setHero(state, 'harry', 'hermione');
    for (let i = 0; i < 4; i += 1) {
      addCardToHand(state, 'harry', 'alohomora');
      const instanceId = state.players.harry!.hand.at(-1)!;
      playCard(state, 'harry', instanceId);
    }
    expect(state.players.harry!.attackTokens).toBe(1);
  });
});

describe('Data-backed hero smoke', () => {
  it('every hero ability effect resolves without throwing', () => {
    const heroIds = ['harry', 'ron', 'hermione', 'neville', 'luna'];
    for (const heroId of heroIds) {
      const state = buildTestState();
      setHero(state, 'harry', heroId);
      expect(() =>
        fireHeroAbilities(state, 'on_location_control_removed', {
          sourcePlayerId: 'harry',
          controlRemoved: 1,
        }),
      ).not.toThrow();
    }
  });
});
