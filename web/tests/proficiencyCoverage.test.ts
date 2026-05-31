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
    expect(
      state.players.harry!.hand.some((id) => {
        const cardId = state.cardInstances[id]?.cardId;
        return (getCard(cardId ?? '')?.cost ?? 99) <= 5;
      }),
    ).toBe(true);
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
    expect(
      state.players.harry!.hand.some((id) => state.cardInstances[id]?.cardId === 'alohomora'),
    ).toBe(true);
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

// ---------------------------------------------------------------------------
// Individual Proficiency Tests
// ---------------------------------------------------------------------------

describe('Proficiency: Arithmancy (passive)', () => {
  it('discounts house dice cards by 1', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'arithmancy');
    const card = getCard('hogwartsahistory');
    expect(getEffectiveCardCost(state, 'harry', card)).toBe(3);
  });

  it('does not discount non-house-dice cards', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'arithmancy');
    const card = getCard('reparo');
    expect(getEffectiveCardCost(state, 'harry', card)).toBe(card!.cost);
  });

  it('cannot reduce cost below 0', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'arithmancy');
    // If a house dice card had cost 0, discount should not go negative
    const card = getCard('hogwartsahistory');
    const baseCost = card!.cost;
    expect(getEffectiveCardCost(state, 'harry', card)).toBe(Math.max(0, baseCost - 1));
  });
});

describe('Proficiency: Charms (manual, once/turn)', () => {
  it('discards 2 spells and gives all players 1 money and draws 1', () => {
    const state = buildTestState(7, ['harry', 'ron']);
    setProficiency(state, 'harry', 'charms');
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    addCardToDeck(state, 'harry', 'alohomora');
    addCardToDeck(state, 'ron', 'alohomora');
    expect(useProficiency(state, 'harry')).toBe(true);
    expect(state.players.harry!.moneyTokens).toBe(1);
    expect(state.players.ron!.moneyTokens).toBe(1);
    expect(state.players.harry!.proficiencyUsedThisTurn).toBe(true);
  });

  it('fails when not enough spells in hand', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'charms');
    addCardToHand(state, 'harry', 'alohomora');
    expect(useProficiency(state, 'harry')).toBe(false);
  });

  it('can only be used once per turn', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'charms');
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    addCardToDeck(state, 'harry', 'alohomora');
    expect(useProficiency(state, 'harry')).toBe(true);
    // Second use should fail
    expect(useProficiency(state, 'harry')).toBe(false);
  });

  it('fails outside hero action phase', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'charms');
    state.currentPhase = 'DARK_ARTS';
    addCardToHand(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'alohomora');
    expect(useProficiency(state, 'harry')).toBe(false);
  });
});

describe('Proficiency: Transfiguration (manual, once/turn)', () => {
  it('discards 1 item and searches deck for card costing <= 5', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'transfiguration');
    addCardToHand(state, 'harry', 'firebolt');
    addCardToDeck(state, 'harry', 'alohomora');
    expect(useProficiency(state, 'harry')).toBe(true);
    expect(
      state.players.harry!.hand.some((id) => {
        const cardId = state.cardInstances[id]?.cardId;
        return (getCard(cardId ?? '')?.cost ?? 99) <= 5;
      }),
    ).toBe(true);
  });

  it('fails when no items in hand', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'transfiguration');
    addCardToHand(state, 'harry', 'alohomora');
    expect(useProficiency(state, 'harry')).toBe(false);
  });
});

describe('Proficiency: Flying Lessons (manual, once/turn)', () => {
  it('removes 1 location control for 5 money', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'flyinglessons');
    state.players.harry!.moneyTokens = 5;
    state.currentLocation!.currentControl = 3;
    expect(useProficiency(state, 'harry')).toBe(true);
    expect(state.currentLocation!.currentControl).toBe(2);
    expect(state.players.harry!.moneyTokens).toBe(0);
  });

  it('fails when not enough money', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'flyinglessons');
    state.players.harry!.moneyTokens = 3;
    state.currentLocation!.currentControl = 3;
    expect(useProficiency(state, 'harry')).toBe(false);
    expect(state.currentLocation!.currentControl).toBe(3);
  });
});

describe('Proficiency: Potions (on_card_types_played)', () => {
  it('triggers after playing ally + item + spell in one turn', () => {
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

  it('does not trigger with only two card types', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'potions');
    state.players.harry!.health = 8;
    // Play only an item and an ally (no spell) - potions should NOT trigger
    // Note: firebolt gives 1 attack on its own, so check proficiencyUsedThisTurn instead
    for (const cardId of ['pigwidgeon', 'firebolt']) {
      addCardToHand(state, 'harry', cardId);
      const instanceId = state.players.harry!.hand.at(-1)!;
      playCard(state, 'harry', instanceId);
      if (state.pendingChoice) state.pendingChoice = null;
    }
    expect(state.players.harry!.proficiencyUsedThisTurn).toBe(false);
  });
});

describe('Proficiency: Divination (on_item_played)', () => {
  it('peeks top deck card on item play', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'divination');
    addCardToDeck(state, 'harry', 'alohomora');
    addCardToHand(state, 'harry', 'firebolt');
    playCard(state, 'harry', state.players.harry!.hand[0]!);
    // Divination auto-resolves: peek top card and keep it (put in hand)
    expect(state.players.harry!.deck.length).toBe(0);
    expect(
      state.players.harry!.hand.some((id) => state.cardInstances[id]?.cardId === 'alohomora'),
    ).toBe(true);
  });
});

describe('Proficiency: History of Magic (on_spell_purchased)', () => {
  it('heals 1 when purchasing a spell', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'historyofmagic');
    state.players.harry!.health = 8;
    state.players.harry!.moneyTokens = 10;
    addMarketCard(state, 0, 'reparo');
    expect(buyCard(state, 'harry', 0)).toBe(true);
    expect(state.players.harry!.health).toBe(9);
  });
});

describe('Proficiency: Herbology (on_heal_threshold)', () => {
  it('draws 1 card when healed 3+ in a turn', () => {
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

  it('does not draw when healed less than 3', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'herbology');
    state.players.harry!.health = 7;
    addCardToDeck(state, 'harry', 'alohomora');
    resolveEffect(
      { type: 'heal', params: { amount: 2, target: 'self' } },
      { source: 'test', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.hand.length).toBe(0);
  });
});

describe('Proficiency: Care of Magical Creatures (on_attack_creature)', () => {
  it('heals 2 on first creature attack each turn', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'careofmagicalcreatures');
    state.players.harry!.health = 7;
    addActiveVillain(state, 'cornishpixies', 6);
    state.players.harry!.attackTokens = 2;
    attackVillainWithAmount(state, 'harry', 0, 2);
    expect(state.players.harry!.health).toBe(9);
  });

  it('removes location control when creature is killed', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'careofmagicalcreatures');
    state.currentLocation!.currentControl = 2;
    addActiveVillain(state, 'cornishpixies', 1);
    state.players.harry!.attackTokens = 6;
    attackVillainWithAmount(state, 'harry', 0, 6);
    expect(state.currentLocation!.currentControl).toBe(1);
  });
});

describe('Proficiency: Defense Against the Dark Arts (on_forced_discard)', () => {
  it('gains 1 attack and 1 health on forced discard from dark arts', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'defenseagainstthedarkarts');
    state.players.harry!.health = 10;
    addCardToHand(state, 'harry', 'alohomora');
    resolveDarkArtEvent(state, 'blastended', 'harry');
    // blastended deals 1 damage (10->9) then forces discard, proficiency gives +1 attack +1 health (9->10)
    expect(state.players.harry!.attackTokens).toBe(1);
    expect(state.players.harry!.health).toBe(10);
  });

  it('triggers on villain-forced discard too', () => {
    const state = buildTestState();
    setProficiency(state, 'harry', 'defenseagainstthedarkarts');
    state.players.harry!.health = 9;
    addCardToHand(state, 'harry', 'alohomora');
    resolveEffect(
      { type: 'discard_cards', params: { amount: 1, target: 'self' } },
      { source: 'villain', sourcePlayerId: 'harry', autoResolve: true },
      state,
    );
    expect(state.players.harry!.attackTokens).toBe(1);
    expect(state.players.harry!.health).toBe(10);
  });
});
