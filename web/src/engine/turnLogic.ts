import type { EffectData, GamePhase, HogwartsGameState, VillainState } from './types';
import { createEmptyPlayer } from './types';
import {
  allLocationsControlled,
  allVillainsDefeated,
  createCardInstance,
  drawCardForPlayer,
  drawDarkArtsEvent,
  getCardInstance,
  getPlayer,
  initializeRng,
  isLocationLost,
  refillMarket,
  resetTurnCounters,
  shuffleArray,
  stunPlayer,
} from './gameState';
import {
  buildDarkArtsDeck,
  buildLocationDeck,
  buildMarketDeck,
  buildVillainDeck,
  getCampaignGame,
  getCard,
  getDarkArt,
  getHero,
  getLocation,
  getStartingDeck,
  getVillain,
  getVillainSlots,
} from './dataManager';
import { resolveEffects, fireOnDiscardEffect, fireVillainTrigger, resolveEffect } from './effectResolver';
import {
  isVillainEffectBlocked,
  resolveVillainOngoingAtPhase,
} from './villainEffects';
import { onHeroSpellPlayed } from './heroAbilities';
import {
  fireCreatureKilledProficiencies,
  getEffectiveCardCost,
  onAttackCreature,
  onCardTypesPlayed,
  onItemPlayed,
  onSpellPurchased,
  useProficiency,
} from './proficiencies';
import {
  canAssignAttackToVillain,
  initializeHorcruxes,
  onHorcruxAllyPlayed,
  onHorcruxAttackAssigned,
  onHorcruxCardAcquired,
  onHorcruxSpellPlayed,
  onHorcruxTurnEnd,
  onHorcruxTurnStart,
} from './horcruxes';

export { useProficiency };

export function setupGame(
  state: HogwartsGameState,
  gameNumber: number,
  heroIds: string[],
  seed = Date.now() % 1_000_000,
): void {
  Object.assign(state, {
    ...state,
    players: {},
    activeVillains: [],
    villainDeck: [],
    villainDiscard: [],
    currentLocation: null,
    locationDeck: [],
    locationDiscard: [],
    darkArtsDeck: [],
    darkArtsDiscard: [],
    darkArtsPlayedThisTurn: [],
    market: { availableCards: ['', '', '', '', '', ''], deck: [] },
    turnOrder: [...heroIds],
    currentPhase: 'SETUP' as GamePhase,
    turnNumber: 0,
    gameNumber,
    isGameOver: false,
    isVictory: false,
    cardInstances: {},
    nextInstanceCounter: 0,
    pendingChoice: null,
    playAllDecisionQueue: [],
    attackAssignments: {},
    focusedVillainIndex: 0,
    healingPreventedThisTurn: false,
    blockVillainEffectsThisTurn: false,
    blockCreatureEffectsThisTurn: false,
    damageDealtThisTurn: 0,
    healOccurredThisTurn: false,
    horcruxState: null,
    horcruxHealingBlockedThisTurn: false,
  });

  initializeRng(seed, state);

  for (const heroId of heroIds) {
    const hero = getHero(heroId);
    if (!hero) continue;
    const player = createEmptyPlayer(heroId, hero.name);
    player.health = hero.starting_hp;
    player.maxHealth = hero.starting_hp;
    state.players[heroId] = player;

    for (const cardId of getStartingDeck(heroId)) {
      const instance = createCardInstance(state, cardId);
      instance.ownerPlayer = heroId;
      instance.zone = 'deck';
      player.deck.push(instance.instanceId);
    }
    shuffleArray(player.deck);
  }

  if (heroIds.length > 0) state.currentPlayerId = heroIds[0]!;

  state.villainDeck = buildVillainDeck(gameNumber);
  shuffleArray(state.villainDeck);

  const slots = getVillainSlots(gameNumber);
  for (let i = 0; i < slots; i += 1) {
    const villainId = state.villainDeck.shift();
    if (villainId) state.activeVillains.push(createVillainState(villainId));
  }

  state.darkArtsDeck = buildDarkArtsDeck(gameNumber);
  shuffleArray(state.darkArtsDeck);

  state.locationDeck = buildLocationDeck(gameNumber);
  shuffleArray(state.locationDeck);
  revealNextLocation(state);

  const marketIds = buildMarketDeck(gameNumber);
  shuffleArray(marketIds);
  const marketInstances: string[] = [];
  for (const cardId of marketIds) {
    const instance = createCardInstance(state, cardId);
    instance.zone = 'market';
    marketInstances.push(instance.instanceId);
  }
  state.market.deck = marketInstances;
  refillMarket(state);

  for (const heroId of heroIds) {
    for (let i = 0; i < 6; i += 1) drawCardForPlayer(state, heroId);
  }

  const campaign = getCampaignGame(gameNumber);
  if (campaign?.special_rules?.includes('horcrux')) {
    initializeHorcruxes(state);
  }

  state.turnNumber = 0;
}

function createVillainState(villainId: string): VillainState {
  const data = getVillain(villainId);
  const hp = data?.hp ?? 5;
  return {
    villainId,
    currentHp: hp,
    maxHp: hp,
    isActive: true,
    isBlocked: false,
    controlTokens: 0,
  };
}

function revealNextLocation(state: HogwartsGameState): string {
  if (state.locationDeck.length === 0) {
    state.currentLocation = null;
    return '';
  }
  const locId = state.locationDeck.shift()!;
  const locData = getLocation(locId);
  state.currentLocation = {
    locationId: locId,
    currentControl: 0,
    maxControl: locData?.max_control ?? 5,
    darkArtsToReveal: locData?.dark_arts_reveal_count ?? 1,
  };
  return locId;
}

export function startTurn(state: HogwartsGameState): void {
  if (!state.currentPlayerId || !state.players[state.currentPlayerId]) return;

  state.turnNumber += 1;
  resetTurnCounters(state);
  onHorcruxTurnStart(state);

  const player = getPlayer(state, state.currentPlayerId);
  if (player?.isStunned) {
    player.isStunned = false;
    player.health = player.maxHealth;
  }

  executeDarkArtsPhase(state);
}

function executeDarkArtsPhase(state: HogwartsGameState): void {
  state.currentPhase = 'DARK_ARTS';
  const loc = state.currentLocation;
  if (!loc) {
    executeVillainPhase(state);
    return;
  }

  for (let i = 0; i < loc.darkArtsToReveal; i += 1) {
    const eventId = drawDarkArtsEvent(state);
    if (!eventId) break;
    const darkArt = getDarkArt(eventId);
    resolveEffects(darkArt?.effects ?? [], {
      sourcePlayerId: state.currentPlayerId,
      source: 'dark_arts',
      autoResolve: true,
    }, state);
  }

  executeVillainPhase(state);
}

function executeVillainPhase(state: HogwartsGameState): void {
  state.currentPhase = 'VILLAIN_PHASE';
  for (const villain of state.activeVillains) {
    if (!villain.isActive) continue;
    if (isVillainEffectBlocked(state, villain.villainId)) continue;
    const ongoing = getVillain(villain.villainId)?.ongoing_effect;
    if (ongoing) {
      resolveVillainOngoingAtPhase(ongoing, state, {
        sourcePlayerId: state.currentPlayerId,
        source: 'villain',
        villainId: villain.villainId,
        autoResolve: true,
      }, resolveEffect);
    }
  }
  state.currentPhase = 'HERO_ACTION';
}

export function playCard(
  state: HogwartsGameState,
  playerId: string,
  cardInstanceId: string,
): boolean {
  if (state.currentPhase !== 'HERO_ACTION') return false;
  const player = getPlayer(state, playerId);
  if (!player?.hand.includes(cardInstanceId)) return false;

  const idx = player.hand.indexOf(cardInstanceId);
  player.hand.splice(idx, 1);
  player.playArea.push(cardInstanceId);
  const ci = getCardInstance(state, cardInstanceId);
  if (ci) ci.zone = 'play_area';

  const card = ci ? getCard(ci.cardId) : undefined;
  if (card?.type === 'spell') {
    player.spellsPlayedThisTurn += 1;
    onHeroSpellPlayed(state, playerId);
    onHorcruxSpellPlayed(state, playerId);
  }
  if (card?.type === 'item') {
    player.itemsPlayedThisTurn += 1;
    onItemPlayed(state, playerId);
  }
  if (card?.type === 'ally') {
    player.alliesPlayedThisTurn += 1;
    onHorcruxAllyPlayed(state, playerId);
  }

  resolveEffects(card?.effects ?? [], {
    sourcePlayerId: playerId,
    sourceCardInstanceId: cardInstanceId,
    source: 'card_play',
    autoResolve: false,
  }, state);

  if (
    player.spellsPlayedThisTurn >= 1
    && player.itemsPlayedThisTurn >= 1
    && player.alliesPlayedThisTurn >= 1
  ) {
    onCardTypesPlayed(state, playerId);
  }

  return true;
}

function hasManualChoice(effect: EffectData): boolean {
  if (effect.type === 'choose_one') return true;
  if (effect.type === 'multi_effect') {
    const effects = (effect.params?.effects as EffectData[] | undefined) ?? [];
    return effects.some(hasManualChoice);
  }
  if (effect.type === 'conditional') {
    return Boolean(
      (effect.then && hasManualChoice(effect.then))
      || (effect.else && hasManualChoice(effect.else)),
    );
  }
  return false;
}

function cardNeedsManualChoice(state: HogwartsGameState, cardInstanceId: string): boolean {
  const ci = getCardInstance(state, cardInstanceId);
  const card = ci ? getCard(ci.cardId) : undefined;
  return (card?.effects ?? []).some(hasManualChoice);
}

function continuePlayAllDecisionQueue(state: HogwartsGameState, playerId: string): void {
  const player = getPlayer(state, playerId);
  if (!player || state.pendingChoice) return;

  while (state.playAllDecisionQueue.length > 0 && !state.pendingChoice) {
    const nextCardId = state.playAllDecisionQueue.shift()!;
    if (player.hand.includes(nextCardId)) {
      playCard(state, playerId, nextCardId);
    }
  }
}

export function playAllCards(state: HogwartsGameState, playerId: string): boolean {
  if (state.currentPhase !== 'HERO_ACTION' || state.pendingChoice) return false;
  const player = getPlayer(state, playerId);
  if (!player) return false;

  const autoCards: string[] = [];
  const decisionCards: string[] = [];
  for (const cardId of player.hand) {
    if (cardNeedsManualChoice(state, cardId)) {
      decisionCards.push(cardId);
    } else {
      autoCards.push(cardId);
    }
  }

  state.playAllDecisionQueue = [...decisionCards];
  for (const cardId of autoCards) {
    if (!player.hand.includes(cardId)) continue;
    playCard(state, playerId, cardId);
    if (state.pendingChoice) {
      state.playAllDecisionQueue = [
        ...autoCards.slice(autoCards.indexOf(cardId) + 1),
        ...state.playAllDecisionQueue,
      ];
      return true;
    }
  }

  continuePlayAllDecisionQueue(state, playerId);
  return true;
}

function shouldAcquireToTopOfDeck(
  state: HogwartsGameState,
  playerId: string,
  purchasedType: string,
): boolean {
  const player = getPlayer(state, playerId);
  if (!player) return false;
  for (const instanceId of player.playArea) {
    const ci = getCardInstance(state, instanceId);
    if (!ci) continue;
    const passive = getCard(ci.cardId)?.passive_effect;
    if (!passive) continue;
    if (passive.type === 'purchased_spells_to_deck' && purchasedType === 'spell') return true;
    if (passive.type === 'purchased_items_to_deck' && purchasedType === 'item') return true;
    if (passive.type === 'purchased_allies_to_deck' && purchasedType === 'ally') return true;
  }
  return false;
}

export function buyCard(
  state: HogwartsGameState,
  playerId: string,
  marketIndex: number,
): boolean {
  if (state.currentPhase !== 'HERO_ACTION') return false;
  const player = getPlayer(state, playerId);
  if (!player) return false;
  const cardInstanceId = state.market.availableCards[marketIndex];
  if (!cardInstanceId) return false;

  const ci = getCardInstance(state, cardInstanceId);
  if (!ci) return false;
  const card = getCard(ci.cardId);
  const cost = getEffectiveCardCost(state, playerId, card);
  if (player.moneyTokens < cost) return false;

  player.moneyTokens -= cost;
  state.market.availableCards[marketIndex] = '';
  ci.ownerPlayer = playerId;

  const toTop = shouldAcquireToTopOfDeck(state, playerId, card?.type ?? '');
  if (toTop) {
    player.deck.unshift(cardInstanceId);
    ci.zone = 'deck';
  } else {
    player.discard.push(cardInstanceId);
    ci.zone = 'discard';
  }

  refillMarket(state);

  if (card?.type === 'spell') {
    onSpellPurchased(state, playerId);
  }

  onHorcruxCardAcquired(state, playerId, card?.cost ?? 0);

  if (shouldTriggerCardCostPurchase(state, cost)) {
    fireVillainTrigger(state, 'deal_damage_on_card_cost', {
      sourcePlayerId: playerId,
      source: 'villain',
    });
  }

  return true;
}

function shouldTriggerCardCostPurchase(state: HogwartsGameState, cost: number): boolean {
  return state.activeVillains.some((villain) => {
    if (!villain.isActive || isVillainEffectBlocked(state, villain.villainId)) return false;
    const ongoing = getVillain(villain.villainId)?.ongoing_effect;
    if (ongoing?.type !== 'deal_damage_on_card_cost') return false;
    return cost >= Number(ongoing.params?.min_cost ?? 0);
  });
}

export function attackVillainWithAmount(
  state: HogwartsGameState,
  playerId: string,
  villainIndex: number,
  amount: number,
): boolean {
  if (state.currentPhase !== 'HERO_ACTION') return false;
  const player = getPlayer(state, playerId);
  if (!player || player.attackTokens <= 0 || amount <= 0) return false;
  const villain = state.activeVillains[villainIndex];
  if (!villain?.isActive) return false;
  if (!canAssignAttackToVillain(state, villain.villainId)) return false;

  const villainData = getVillain(villain.villainId);
  if (villainData?.type === 'creature') {
    onAttackCreature(state, playerId);
  }

  const damage = Math.min(amount, player.attackTokens);
  player.attackTokens -= damage;
  villain.currentHp -= damage;
  onHorcruxAttackAssigned(state, playerId, damage);

  if (villain.currentHp <= 0) defeatVillain(state, villainIndex, villainData?.type === 'creature', playerId);

  return true;
}

function defeatVillain(
  state: HogwartsGameState,
  villainIndex: number,
  isCreature = false,
  killerId?: string,
): void {
  const villain = state.activeVillains[villainIndex];
  if (!villain) return;
  villain.isActive = false;
  const killer = getPlayer(state, killerId ?? state.currentPlayerId);
  if (killer) killer.villainsKilledThisTurn += 1;
  const data = getVillain(villain.villainId);
  if (data?.death_effect && data.death_effect.type !== 'none') {
    resolveEffects([data.death_effect], {
      sourcePlayerId: killerId ?? state.currentPlayerId,
      source: 'villain_death',
      villainId: villain.villainId,
      autoResolve: true,
    }, state);
  }
  if (isCreature && killerId) {
    fireCreatureKilledProficiencies(state, killerId);
  }
}

export function endTurn(state: HogwartsGameState): void {
  executeCleanupPhase(state);
}

function executeCleanupPhase(state: HogwartsGameState): void {
  state.currentPhase = 'CLEANUP';
  const player = getPlayer(state, state.currentPlayerId);
  if (!player) return;

  while (player.hand.length > 0) {
    const id = player.hand.pop()!;
    player.discard.push(id);
    const ci = getCardInstance(state, id);
    if (ci) ci.zone = 'discard';
    fireOnDiscardEffect(state, id, state.currentPlayerId);
  }

  while (player.playArea.length > 0) {
    const id = player.playArea.pop()!;
    player.discard.push(id);
    const ci = getCardInstance(state, id);
    if (ci) ci.zone = 'discard';
    fireOnDiscardEffect(state, id, state.currentPlayerId);
  }

  player.attackTokens = 0;
  player.moneyTokens = 0;

  onHorcruxTurnEnd(state);

  for (let i = 0; i < 6; i += 1) drawCardForPlayer(state, state.currentPlayerId);

  refillMarket(state);
  resolveLocationControlAtCleanup(state);
  refillDefeatedVillainSlots(state);
  reviveStunnedHeroes(state);

  if (checkWinCondition(state) || checkLossCondition(state)) {
    state.currentPhase = 'GAME_OVER';
    return;
  }
}

function resolveLocationControlAtCleanup(state: HogwartsGameState): void {
  if (!isLocationLost(state) || !state.currentLocation) return;
  const captured = state.currentLocation.locationId;
  state.locationDiscard.push(captured);
  revealNextLocation(state);
}

function refillDefeatedVillainSlots(state: HogwartsGameState): void {
  for (let i = 0; i < state.activeVillains.length; i += 1) {
    const villain = state.activeVillains[i]!;
    if (villain.isActive) continue;
    if (villain.villainId && !state.villainDiscard.includes(villain.villainId)) {
      state.villainDiscard.push(villain.villainId);
    }
    if (state.villainDeck.length === 0) continue;
    const newId = state.villainDeck.shift()!;
    state.activeVillains[i] = createVillainState(newId);
    fireVillainTrigger(state, 'damage_all_on_new_villain', {
      sourcePlayerId: state.currentPlayerId,
      source: 'villain',
    });
  }
}

function reviveStunnedHeroes(state: HogwartsGameState): void {
  for (const player of Object.values(state.players)) {
    if (player.isStunned) {
      player.isStunned = false;
      player.health = player.maxHealth;
    }
  }
}

export function checkWinCondition(state: HogwartsGameState): boolean {
  if (allVillainsDefeated(state)) {
    state.isGameOver = true;
    state.isVictory = true;
    return true;
  }
  return false;
}

export function checkLossCondition(state: HogwartsGameState): boolean {
  if (allLocationsControlled(state)) {
    state.isGameOver = true;
    state.isVictory = false;
    return true;
  }
  return false;
}

export function resolveChoice(state: HogwartsGameState, optionIndex: number): boolean {
  const pending = state.pendingChoice;
  if (!pending) return false;
  const option = pending.options[optionIndex];
  if (!option) return false;
  state.pendingChoice = null;
  resolveEffects([option.effect], { ...pending.context, autoResolve: true }, state);
  continuePlayAllDecisionQueue(state, pending.context.sourcePlayerId ?? state.currentPlayerId);
  return true;
}

export { stunPlayer, createVillainState, revealNextLocation };
