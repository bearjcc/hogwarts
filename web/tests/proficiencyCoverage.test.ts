import { describe, expect, it } from 'vitest';
import {
  collectProficiencyEffectTypes,
  collectProficiencyTriggers,
  unknownProficiencyEffectTypes,
  unknownProficiencyTriggers,
} from '../src/engine/effectInventory';
import { getEffectiveCardCost } from '../src/engine/proficiencies';
import { getCard } from '../src/engine/dataManager';
import { resolveEffect } from '../src/engine/effectResolver';
import {
  attackVillainWithAmount,
  buyCard,
  playCard,
  useProficiency,
} from '../src/engine/turnLogic';
import { resolveDarkArtEvent } from './helpers/testGameState';
import {
  addActiveVillain,
  addCardToDeck,
  addCardToHand,
  addMarketCard,
  buildTestState,
  setProficiency,
} from './helpers/testGameState';

describe('Proficiency inventory', () => {
  it('maps every declared proficiency effect type to supported or explicit unsupported', () => {
    expect(unknownProficiencyEffectTypes()).toEqual([]);
  });

  it('maps every declared proficiency trigger to supported triggers', () => {
    expect(unknownProficiencyTriggers()).toEqual([]);
  });

  it('lists proficiency effects and triggers found in data', () => {
    expect(collectProficiencyEffectTypes().size).toBeGreaterThan(0);
    expect(collectProficiencyTriggers().size).toBe(8);
  });
});

describe('Proficiency families', () => {
  it('arithmancy discounts house dice market cards by 1', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'arithmancy');
    const card = getCard('hogwartsahistory');
    expect(getEffectiveCardCost(state, 'harry', card)).toBe(3);
  });

  it('charms manual use discards two spells and buffs all players', () => {
    const state = buildTestState(7, ['harry', 'ron']);
    setProficiency(state, 'harry', 'charms');
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    addCardToDeck(state, 'harry', 'alohomora');
    addCardToDeck(state, 'ron', 'alohomora');
    expect(useProficiency(state, 'harry')).toBe(true);
    expect(state.players.harry!.hand.length).toBe(1);
    expect(state.players.harry!.moneyTokens).toBe(1);
    expect(state.players.ron!.moneyTokens).toBe(1);
    expect(state.players.harry!.proficiencyUsedThisTurn).toBe(true);
  });

  it('transfiguration searches deck for an affordable card', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'transfiguration');
    addCardToHand(state, 'harry', 'firebolt');
    addCardToDeck(state, 'harry', 'alohomora');
    addCardToDeck(state, 'harry', 'hedwig');
    expect(useProficiency(state, 'harry')).toBe(true);
    expect(state.players.harry!.hand.some((id) => {
      const cardId = state.cardInstances[id]?.cardId;
      return (getCard(cardId ?? '')?.cost ?? 99) <= 5;
    })).toBe(true);
  });

  it('flying lessons removes location control for 5 money', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'flyinglessons');
    state.players.harry!.moneyTokens = 5;
    state.currentLocation!.currentControl = 3;
    expect(useProficiency(state, 'harry')).toBe(true);
    expect(state.currentLocation!.currentControl).toBe(2);
    expect(state.players.harry!.moneyTokens).toBe(0);
  });

  it('potions triggers after playing ally item and spell in one turn', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'potions');
    state.players.harry!.health = 8;
    for (const cardId of ['pigwidgeon', 'firebolt', 'alohomora']) {
      addCardToHand(state, 'harry', cardId);
      const instanceId = state.players.harry!.hand.at(-1)!;
      playCard(state, 'harry', instanceId);
      if (state.pendingChoice) state.pendingChoice = null;
    }
    expect(state.players.harry!.attackTokens).toBeGreaterThan(0);
    expect(state.players.harry!.health).toBeGreaterThan(8);
  });

  it('motion divination peeks top deck card into hand on item play', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'divination');
    addCardToDeck(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'firebolt');
    playCard(state, 'harry', state.players.harry!.hand[0]!);
    expect(state.players.harry!.deck.length).toBe(0);
    expect(state.players.harry!.hand.some((id) => state.cardInstances[id]?.cardId === 'alohomora')).toBe(true);
  });

  it('history of magic heals on spell purchase', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'historyofmagic');
    state.players.harry!.health = 8;
    state.players.harry!.moneyTokens = 10;
    addMarketCard(state, 0, 'reparo');
    expect(buyCard(state, 'harry', 0)).toBe(true);
    expect(state.players.harry!.health).toBe(9);
  });

  it('herbology draws when a player is healed 3 in a turn', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'herbology');
    state.players.harry!.health = 5;
    addCardToDeck(state, 'harry', 'alohomora');
    resolveEffect(
      { type: 'heal', params: { amount: 3, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.health).toBe(8);
    expect(state.players.harry!.hand.length).toBe(1);
  });

  it('care of magical creatures heals on first creature attack and removes control on kill', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'careofmagicalcreatures');
    state.players.harry!.health = 8;
    state.currentLocation!.currentControl = 2;
    addActiveVillain(state, 'cornishpixies', 1);
    state.players.harry!.attackTokens = 6;
    attackVillainWithAmount(state, 'harry', 0, 6);
    expect(state.players.harry!.health).toBe(10);
    expect(state.currentLocation!.currentControl).toBe(1);
  });

  it('defense against the dark arts triggers on forced dark arts discard', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'defenseagainstthedarkarts');
    state.players.harry!.health = 10;
    addCardToHand(state, 'harry', 'alohomora');
    resolveDarkArtEvent(state, 'blastended', 'harry');
    expect(state.players.harry!.attackTokens).toBe(1);
    expect(state.players.harry!.health).toBe(10);
  });
});

describe('Data-backed proficiency smoke', () => {
  it('every manual proficiency resolves without throwing when costs are met', () => {
    const manual = ['charms', 'transfiguration', 'flyinglessons'];
    for (const proficiencyId of manual) {
      const state = buildTestState();
      setProficiency(state, 'harry', proficiencyId);
      state.players.harry!.moneyTokens = 10;
      addCardToHand(state, 'harry', 'alohomora');
      addCardToHand(state, 'harry', 'alohomora');
      addCardToHand(state, 'harry', 'firebolt');
      addCardToDeck(state, 'harry', 'alohomora');
      state.currentLocation!.currentControl = 2;
      expect(() => useProficiency(state, 'harry')).not.toThrow();
    }
  });
});
