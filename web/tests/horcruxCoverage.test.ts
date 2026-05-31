import { describe, expect, it } from 'vitest';
import { getHorcruxIds } from '../src/engine/dataManager';
import { addLocationControl, removeLocationControl } from '../src/engine/gameState';
import { resolveEffect } from '../src/engine/effectResolver';
import {
  collectHorcruxEffectTypes,
  collectHorcruxOngoingTriggers,
  collectHorcruxRewardTriggers,
  unknownHorcruxEffectTypes,
  unknownHorcruxOngoingTriggers,
  unknownHorcruxRewardTriggers,
} from '../src/engine/effectInventory';
import {
  allHorcruxesDestroyed,
  assignHouseDiceSymbolToHorcrux,
  canAssignAttackToVillain,
  getActiveHorcrux,
  useHorcruxReward,
} from '../src/engine/horcruxes';
import { attackVillainWithAmount, buyCard, endTurn, startTurn } from '../src/engine/turnLogic';
import horcruxes from '@data/horcrux/horcrux.json';
import type { HorcruxSymbol } from '../src/engine/types';
import {
  addActiveVillain,
  addCardToHand,
  addMarketCard,
  buildTestState,
  initHorcruxes,
  playCardFromHand,
} from './helpers/testGameState';

describe('Horcrux inventory', () => {
  it('maps every horcrux effect type to supported types', () => {
    expect(unknownHorcruxEffectTypes()).toEqual([]);
  });

  it('maps every horcrux ongoing trigger to supported triggers', () => {
    expect(unknownHorcruxOngoingTriggers()).toEqual([]);
  });

  it('maps every horcrux reward trigger to supported triggers', () => {
    expect(unknownHorcruxRewardTriggers()).toEqual([]);
  });

  it('lists six horcruxes in stack order', () => {
    expect(getHorcruxIds()).toHaveLength(6);
    expect(collectHorcruxEffectTypes().size).toBeGreaterThan(0);
    expect(collectHorcruxOngoingTriggers().size).toBe(6);
    expect(collectHorcruxRewardTriggers().size).toBe(6);
    const orders = Object.values(horcruxes)
      .map((h) => h.order)
      .sort((a, b) => a - b);
    expect(orders).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('Horcrux ongoing effects', () => {
  it('diary damages hero when an ally is played', () => {
    const state = buildTestState();
    initHorcruxes(state);
    expect(getActiveHorcrux(state)?.id).toBe('diary');
    addCardToHand(state, 'harry', 'hedwig');
    const before = state.players.harry!.health;
    playCardFromHand(state, 'harry', 'hedwig');
    expect(state.players.harry!.health).toBe(before - 1);
  });

  it('ring damages hero when assigning 2+ attack', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'ring';
    state.horcruxState!.rolledSymbols = [];
    addActiveVillain(state, 'dracomalfoy');
    state.players.harry!.attackTokens = 3;
    const before = state.players.harry!.health;
    attackVillainWithAmount(state, 'harry', 0, 2);
    expect(state.players.harry!.health).toBe(before - 2);
  });

  it('cup damages hero when acquiring a 4+ cost card', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'cup';
    addMarketCard(state, 0, 'hogwartsahistory');
    state.players.harry!.moneyTokens = 6;
    const before = state.players.harry!.health;
    buyCard(state, 'harry', 0);
    expect(state.players.harry!.health).toBe(before - 1);
  });

  it('nagini damages active hero and blocks healing at turn start', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'nagini';
    const before = state.players.harry!.health;
    startTurn(state);
    expect(state.players.harry!.health).toBe(before - 1);
    resolveEffect(
      { type: 'heal', params: { amount: 3, target: 'self' } },
      { sourcePlayerId: 'harry', source: 'test', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(before - 1);
  });
});

describe('Horcrux rewards and destroy flow', () => {
  it('diary reward heals when destroyer plays two allies in one turn', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'ring';
    state.players.harry!.destroyedHorcruxIds = ['diary'];
    state.players.harry!.health = 5;
    addCardToHand(state, 'harry', 'hedwig');
    addCardToHand(state, 'harry', 'oliverwood');
    playCardFromHand(state, 'harry', 'hedwig');
    playCardFromHand(state, 'harry', 'oliverwood');
    endTurn(state);
    expect(state.players.harry!.health).toBeGreaterThan(5);
  });

  it('ring reward grants attack when location control is removed', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.players.harry!.destroyedHorcruxIds = ['ring'];
    addLocationControl(state, 2);
    removeLocationControl(state, 1);
    expect(state.players.harry!.attackTokens).toBe(1);
  });

  it('locket manual reward removes location control when two cards discarded', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.players.harry!.destroyedHorcruxIds = ['locket'];
    addLocationControl(state, 2);
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    expect(useHorcruxReward(state, 'harry', 'locket')).toBe(true);
    expect(state.currentLocation!.currentControl).toBe(1);
  });

  it('destroying diary advances stack and grants reward holder', () => {
    const state = buildTestState();
    initHorcruxes(state);
    assignHouseDiceSymbolToHorcrux(state, 'harry', 'draw');
    expect(state.horcruxState!.activeHorcruxId).toBe('ring');
    expect(state.players.harry!.destroyedHorcruxIds).toContain('diary');
  });

  it('blocks voldemort attack until all horcruxes destroyed', () => {
    const state = buildTestState();
    initHorcruxes(state);
    addActiveVillain(state, 'voldemort', 20);
    state.players.harry!.attackTokens = 5;
    expect(canAssignAttackToVillain(state, 'voldemort')).toBe(false);
    expect(attackVillainWithAmount(state, 'harry', 0, 2)).toBe(false);
    state.horcruxState!.activeHorcruxId = null;
    state.horcruxState!.stack = [];
    expect(canAssignAttackToVillain(state, 'voldemort')).toBe(true);
    expect(attackVillainWithAmount(state, 'harry', 0, 2)).toBe(true);
  });

  it('all horcruxes destroyed when stack empty', () => {
    const state = buildTestState();
    initHorcruxes(state);
    for (const horcrux of Object.values(horcruxes)) {
      for (const symbol of horcrux.destroy_symbols as HorcruxSymbol[]) {
        assignHouseDiceSymbolToHorcrux(state, 'harry', symbol);
      }
    }
    expect(allHorcruxesDestroyed(state)).toBe(true);
    expect(state.players.harry!.destroyedHorcruxIds).toHaveLength(6);
  });
});

// ---------------------------------------------------------------------------
// Individual Horcrux Ongoing Effect Tests
// ---------------------------------------------------------------------------

describe('Horcrux: Diary - ongoing on_ally_played', () => {
  it('damages hero 1 when an ally is played', () => {
    const state = buildTestState();
    initHorcruxes(state);
    expect(getActiveHorcrux(state)?.id).toBe('diary');
    addCardToHand(state, 'harry', 'hedwig');
    const before = state.players.harry!.health;
    playCardFromHand(state, 'harry', 'hedwig');
    expect(state.players.harry!.health).toBe(before - 1);
  });

  it('damages for each ally played', () => {
    const state = buildTestState();
    initHorcruxes(state);
    addCardToHand(state, 'harry', 'hedwig');
    addCardToHand(state, 'harry', 'oliverwood');
    const before = state.players.harry!.health;
    playCardFromHand(state, 'harry', 'hedwig');
    playCardFromHand(state, 'harry', 'oliverwood');
    expect(state.players.harry!.health).toBe(before - 2);
  });
});

describe('Horcrux: Ring - ongoing on_attack_assigned_gte', () => {
  it('damages hero 2 when assigning 2+ attack to a villain', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'ring';
    state.horcruxState!.rolledSymbols = [];
    addActiveVillain(state, 'dracomalfoy');
    state.players.harry!.attackTokens = 3;
    const before = state.players.harry!.health;
    attackVillainWithAmount(state, 'harry', 0, 2);
    expect(state.players.harry!.health).toBe(before - 2);
  });

  it('does not damage when assigning less than 2 attack', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'ring';
    state.horcruxState!.rolledSymbols = [];
    addActiveVillain(state, 'dracomalfoy');
    state.players.harry!.attackTokens = 3;
    const before = state.players.harry!.health;
    attackVillainWithAmount(state, 'harry', 0, 1);
    expect(state.players.harry!.health).toBe(before);
  });
});

describe('Horcrux: Locket - ongoing on_spell_played', () => {
  it('damages hero 1 when a spell is played', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'locket';
    state.horcruxState!.rolledSymbols = [];
    addCardToHand(state, 'harry', 'alohomora');
    const before = state.players.harry!.health;
    playCardFromHand(state, 'harry', 'alohomora');
    expect(state.players.harry!.health).toBe(before - 1);
  });
});

describe('Horcrux: Cup - ongoing on_card_acquired_cost_gte', () => {
  it('damages hero 1 when acquiring a card costing 4+', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'cup';
    state.horcruxState!.rolledSymbols = [];
    addMarketCard(state, 0, 'hogwartsahistory');
    state.players.harry!.moneyTokens = 6;
    const before = state.players.harry!.health;
    buyCard(state, 'harry', 0);
    expect(state.players.harry!.health).toBe(before - 1);
  });

  it('does not damage when acquiring a card costing less than 4', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'cup';
    state.horcruxState!.rolledSymbols = [];
    addMarketCard(state, 0, 'reparo');
    state.players.harry!.moneyTokens = 10;
    const before = state.players.harry!.health;
    buyCard(state, 'harry', 0);
    expect(state.players.harry!.health).toBe(before);
  });
});

describe('Horcrux: Diadem - ongoing on_location_control_added', () => {
  it('damages active hero 2 when location control is added', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'diadem';
    state.horcruxState!.rolledSymbols = [];
    const before = state.players.harry!.health;
    addLocationControl(state, 1);
    expect(state.players.harry!.health).toBe(before - 2);
  });
});

describe('Horcrux: Nagini - ongoing on_turn_start', () => {
  it('damages active hero 1 and blocks healing at turn start', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'nagini';
    state.horcruxState!.rolledSymbols = [];
    state.darkArtsDeck = [];
    const before = state.players.harry!.health;
    startTurn(state);
    expect(state.players.harry!.health).toBe(before - 1);
    // Healing should be blocked
    resolveEffect(
      { type: 'heal', params: { amount: 3, target: 'self' } },
      { sourcePlayerId: 'harry', source: 'test', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(before - 1);
  });
});

// ---------------------------------------------------------------------------
// Individual Horcrux Reward Tests
// ---------------------------------------------------------------------------

describe('Horcrux: Diary - reward on_allies_played_threshold', () => {
  it('heals a player 2 when destroyer plays 2+ allies in one turn', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'ring';
    state.players.harry!.destroyedHorcruxIds = ['diary'];
    state.players.harry!.health = 5;
    addCardToHand(state, 'harry', 'hedwig');
    addCardToHand(state, 'harry', 'oliverwood');
    playCardFromHand(state, 'harry', 'hedwig');
    playCardFromHand(state, 'harry', 'oliverwood');
    endTurn(state);
    expect(state.players.harry!.health).toBeGreaterThan(5);
  });
});

describe('Horcrux: Ring - reward on_location_control_removed', () => {
  it('grants all players 1 attack when location control is removed', () => {
    const state = buildTestState(7, ['harry', 'ron']);
    initHorcruxes(state);
    state.players.harry!.destroyedHorcruxIds = ['ring'];
    addLocationControl(state, 2);
    removeLocationControl(state, 1);
    expect(state.players.harry!.attackTokens).toBe(1);
    expect(state.players.ron!.attackTokens).toBe(1);
  });
});

describe('Horcrux: Locket - reward manual', () => {
  it('removes 1 location control when 2 cards discarded from hand', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.players.harry!.destroyedHorcruxIds = ['locket'];
    addLocationControl(state, 2);
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    expect(useHorcruxReward(state, 'harry', 'locket')).toBe(true);
    expect(state.currentLocation!.currentControl).toBe(1);
  });

  it('fails when not enough cards in hand', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.players.harry!.destroyedHorcruxIds = ['locket'];
    addCardToHand(state, 'harry', 'alohomora');
    expect(useHorcruxReward(state, 'harry', 'locket')).toBe(false);
  });

  it('fails when player does not have the horcrux reward', () => {
    const state = buildTestState();
    initHorcruxes(state);
    addLocationControl(state, 2);
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    expect(useHorcruxReward(state, 'harry', 'locket')).toBe(false);
  });
});

describe('Horcrux: Cup - reward on_self_card_acquired', () => {
  it('grants all players 1 attack and 2 influence when acquiring a card', () => {
    const state = buildTestState(7, ['harry', 'ron']);
    initHorcruxes(state);
    state.players.harry!.destroyedHorcruxIds = ['cup'];
    addMarketCard(state, 0, 'reparo');
    state.players.harry!.moneyTokens = 10;
    buyCard(state, 'harry', 0);
    expect(state.players.harry!.attackTokens).toBe(1);
    expect(state.players.ron!.attackTokens).toBe(1);
    expect(state.players.harry!.moneyTokens).toBeGreaterThan(6);
    expect(state.players.ron!.moneyTokens).toBe(2);
  });
});

describe('Horcrux: Diadem - reward on_spell_played', () => {
  it('grants 1 attack when a spell is played', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.players.harry!.destroyedHorcruxIds = ['diadem'];
    addCardToHand(state, 'harry', 'alohomora');
    playCardFromHand(state, 'harry', 'alohomora');
    expect(state.players.harry!.attackTokens).toBe(1);
  });
});

describe('Horcrux: Nagini - reward immediate', () => {
  it('grants all players 2 attack when destroyed', () => {
    const state = buildTestState(7, ['harry', 'ron']);
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'nagini';
    state.horcruxState!.stack = ['nagini'];
    // Destroy nagini by providing its destroy symbols
    for (const symbol of horcruxes.nagini.destroy_symbols as HorcruxSymbol[]) {
      assignHouseDiceSymbolToHorcrux(state, 'harry', symbol);
    }
    expect(state.players.harry!.attackTokens).toBe(2);
    expect(state.players.ron!.attackTokens).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// Horcrux + Healing Block Interaction
// ---------------------------------------------------------------------------

describe('Horcrux healing block interactions', () => {
  it('Nagini blocks healing for the entire turn', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'nagini';
    state.horcruxState!.rolledSymbols = [];
    state.darkArtsDeck = [];
    startTurn(state);
    expect(state.horcruxHealingBlockedThisTurn).toBe(true);
    resolveEffect(
      { type: 'heal', params: { amount: 5, target: 'self' } },
      { sourcePlayerId: 'harry', source: 'test', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBeLessThan(10);
  });

  it('healing block resets when no nagini active', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'diary';
    state.darkArtsDeck = [];
    state.players.harry!.health = 7;
    startTurn(state);
    resolveEffect(
      { type: 'heal', params: { amount: 2, target: 'self' } },
      { sourcePlayerId: 'harry', source: 'test', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(9);
  });
});

// ---------------------------------------------------------------------------
// Horcrux Destroy Symbol Matching
// ---------------------------------------------------------------------------

describe('Horcrux destroy symbol matching', () => {
  it('diary requires draw symbol', () => {
    const state = buildTestState();
    initHorcruxes(state);
    expect(getActiveHorcrux(state)?.destroy_symbols).toContain('draw');
    assignHouseDiceSymbolToHorcrux(state, 'harry', 'draw');
    expect(state.horcruxState!.activeHorcruxId).toBe('ring');
  });

  it('ring requires attack symbol', () => {
    const state = buildTestState();
    initHorcruxes(state);
    // Skip diary first
    assignHouseDiceSymbolToHorcrux(state, 'harry', 'draw');
    expect(state.horcruxState!.activeHorcruxId).toBe('ring');
    // Now destroy ring with attack symbol
    assignHouseDiceSymbolToHorcrux(state, 'harry', 'attack');
    expect(state.horcruxState!.activeHorcruxId).toBe('locket');
  });

  it('nagini requires multiple symbols (influence, attack, heal, draw)', () => {
    const state = buildTestState();
    initHorcruxes(state);
    state.horcruxState!.activeHorcruxId = 'nagini';
    state.horcruxState!.stack = ['nagini'];
    // Provide all required symbols one at a time
    assignHouseDiceSymbolToHorcrux(state, 'harry', 'influence');
    expect(state.horcruxState!.activeHorcruxId).toBe('nagini');
    assignHouseDiceSymbolToHorcrux(state, 'harry', 'attack');
    expect(state.horcruxState!.activeHorcruxId).toBe('nagini');
    assignHouseDiceSymbolToHorcrux(state, 'harry', 'heal');
    expect(state.horcruxState!.activeHorcruxId).toBe('nagini');
    assignHouseDiceSymbolToHorcrux(state, 'harry', 'draw');
    expect(state.horcruxState!.activeHorcruxId).toBeNull();
  });
});
