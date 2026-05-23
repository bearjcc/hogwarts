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
import {
  attackVillainWithAmount,
  buyCard,
  endTurn,
  startTurn,
} from '../src/engine/turnLogic';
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
    const orders = Object.values(horcruxes).map((h) => h.order).sort((a, b) => a - b);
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
