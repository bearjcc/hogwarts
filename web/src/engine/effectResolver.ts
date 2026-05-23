import type { EffectContext, EffectData, HogwartsGameState, PlayerState } from './types';
import {
  addLocationControl,
  drawCardForPlayer,
  getCardInstance,
  getCurrentPlayer,
  getPlayer,
  removeLocationControl,
  stunPlayer,
} from './gameState';
import { getCard } from './dataManager';

function discardCardsFromHand(
  player: PlayerState,
  amount: number,
  state: HogwartsGameState,
  playerId: string,
): void {
  const count = Math.min(amount, player.hand.length);
  for (let i = 0; i < count; i += 1) {
    if (player.hand.length === 0) break;
    const cardInstanceId = player.hand.pop()!;
    player.discard.push(cardInstanceId);
    const ci = getCardInstance(state, cardInstanceId);
    if (ci) {
      ci.zone = 'discard';
      ci.ownerPlayer = playerId;
    }
  }
}

function discardCardTypeFromHand(
  player: PlayerState,
  cardType: string,
  state: HogwartsGameState,
  playerId: string,
): void {
  for (let i = 0; i < player.hand.length; i += 1) {
    const cardInstanceId = player.hand[i]!;
    const ci = getCardInstance(state, cardInstanceId);
    if (!ci) continue;
    const card = getCard(ci.cardId);
    if (card?.type !== cardType) continue;
    player.hand.splice(i, 1);
    player.discard.push(cardInstanceId);
    ci.zone = 'discard';
    ci.ownerPlayer = playerId;
    break;
  }
}

function getTargetPlayerIds(
  targetSpec: string,
  state: HogwartsGameState,
  context: EffectContext,
): string[] {
  switch (targetSpec) {
    case 'self':
      return context.sourcePlayerId ? [context.sourcePlayerId] : [state.currentPlayerId];
    case 'active_player':
      return [state.currentPlayerId];
    case 'all_players':
      return Object.keys(state.players);
    case 'other_players': {
      const source = context.sourcePlayerId ?? state.currentPlayerId;
      return Object.keys(state.players).filter((id) => id !== source);
    }
    default:
      return [state.currentPlayerId];
  }
}

function calculateDamage(player: PlayerState, baseDamage: number, state: HogwartsGameState): number {
  let damage = baseDamage;
  for (const instanceId of player.playArea) {
    const ci = getCardInstance(state, instanceId);
    if (ci?.cardId === 'invisibilitycloak') {
      damage = Math.max(0, damage - 1);
      break;
    }
  }
  return damage;
}

function playedCardTypeThisTurn(player: PlayerState, cardType: string): boolean {
  switch (cardType) {
    case 'spell':
      return player.spellsPlayedThisTurn > 0;
    case 'item':
      return player.itemsPlayedThisTurn > 0;
    case 'ally':
      return player.alliesPlayedThisTurn > 0;
    default:
      return false;
  }
}

function hasCardInPlay(player: PlayerState, cardId: string, state: HogwartsGameState): boolean {
  return player.playArea.some((id) => getCardInstance(state, id)?.cardId === cardId);
}

function villainInPlay(villainId: string, state: HogwartsGameState): boolean {
  return state.activeVillains.some((v) => v.isActive && v.villainId === villainId);
}

function otherPlayerHasCardInHand(
  cardId: string,
  state: HogwartsGameState,
  context: EffectContext,
): boolean {
  const source = context.sourcePlayerId ?? state.currentPlayerId;
  return Object.entries(state.players).some(
    ([id, p]) =>
      id !== source && p.hand.some((hid) => getCardInstance(state, hid)?.cardId === cardId),
  );
}

function otherPlayerHasKeywordInPlay(
  keyword: string,
  state: HogwartsGameState,
  context: EffectContext,
): boolean {
  const source = context.sourcePlayerId ?? state.currentPlayerId;
  for (const [id, player] of Object.entries(state.players)) {
    if (id === source) continue;
    for (const instanceId of player.playArea) {
      const ci = getCardInstance(state, instanceId);
      if (!ci) continue;
      const card = getCard(ci.cardId);
      if (card?.keywords?.includes(keyword)) return true;
    }
  }
  return false;
}

function evaluateCondition(
  condition: Record<string, unknown>,
  state: HogwartsGameState,
  context: EffectContext,
): boolean {
  const type = String(condition.type ?? '');
  const player = getCurrentPlayer(state);
  if (!player) return false;

  switch (type) {
    case 'villain_killed_this_turn':
      return player.villainsKilledThisTurn > 0;
    case 'ally_played_this_turn':
      return player.alliesPlayedThisTurn > 0;
    case 'card_type_played_this_turn':
      return playedCardTypeThisTurn(player, String(condition.card_type ?? ''));
    case 'card_in_play':
      return hasCardInPlay(player, String(condition.card_id ?? ''), state);
    case 'at_max_health':
      return player.health >= player.maxHealth;
    case 'villain_in_play':
      return villainInPlay(String(condition.villain_id ?? ''), state);
    case 'card_in_other_player_hand':
      return otherPlayerHasCardInHand(String(condition.card_id ?? ''), state, context);
    case 'other_player_has_keyword_in_play':
      return otherPlayerHasKeywordInPlay(String(condition.keyword ?? ''), state, context);
    case 'always':
      return true;
    default:
      return false;
  }
}

export function resolveEffect(
  effect: EffectData,
  context: EffectContext,
  state: HogwartsGameState,
): void {
  if (!effect?.type) return;

  if (effect.type === 'multi_effect') {
    const effects = (effect.params?.effects as EffectData[]) ?? [];
    for (const sub of effects) resolveEffect(sub, context, state);
    return;
  }

  const params = effect.params ?? {};

  switch (effect.type) {
    case 'gain_attack': {
      const amount = Number(params.amount ?? 0);
      const targets = getTargetPlayerIds(String(params.target ?? 'self'), state, context);
      for (const id of targets) {
        const p = getPlayer(state, id);
        if (p) p.attackTokens += amount;
      }
      break;
    }
    case 'gain_influence': {
      const amount = Number(params.amount ?? 0);
      const targets = getTargetPlayerIds(String(params.target ?? 'self'), state, context);
      for (const id of targets) {
        const p = getPlayer(state, id);
        if (p) p.moneyTokens += amount;
      }
      break;
    }
    case 'draw_cards': {
      const amount = Number(params.amount ?? 0);
      const targets = getTargetPlayerIds(String(params.target ?? 'self'), state, context);
      for (const id of targets) {
        for (let i = 0; i < amount; i += 1) drawCardForPlayer(state, id);
      }
      break;
    }
    case 'heal': {
      const amount = Number(params.amount ?? 0);
      const targets = getTargetPlayerIds(String(params.target ?? 'self'), state, context);
      for (const id of targets) {
        const p = getPlayer(state, id);
        if (p && !p.isStunned) {
          p.health = Math.min(p.maxHealth, p.health + amount);
        }
      }
      break;
    }
    case 'deal_damage': {
      const amount = Number(params.amount ?? 0);
      const targets = getTargetPlayerIds(String(params.target ?? 'active_player'), state, context);
      for (const id of targets) {
        const p = getPlayer(state, id);
        if (!p || p.isStunned) continue;
        const dmg = calculateDamage(p, amount, state);
        p.health = Math.max(0, p.health - dmg);
        if (p.health <= 0) stunPlayer(state, id);
      }
      break;
    }
    case 'add_location_control':
      addLocationControl(state, Number(params.amount ?? 0));
      break;
    case 'remove_location_control':
      removeLocationControl(state, Number(params.amount ?? 0));
      break;
    case 'discard_cards': {
      const amount = Number(params.amount ?? 0);
      const cardType = String(params.card_type ?? '');
      const targets = getTargetPlayerIds(String(params.target ?? 'active_player'), state, context);
      for (const id of targets) {
        const p = getPlayer(state, id);
        if (!p) continue;
        if (cardType) {
          discardCardTypeFromHand(p, cardType, state, id);
        } else {
          discardCardsFromHand(p, amount, state, id);
        }
      }
      break;
    }
    case 'choose_one': {
      const options = (params.options as { label: string; effect: EffectData }[]) ?? [];
      if (options.length === 0) return;
      if (context.autoResolve) {
        resolveEffect(options[0]!.effect, context, state);
      } else if (!state.pendingChoice) {
        state.pendingChoice = {
          choiceId: `choice_${Date.now()}`,
          options,
          context,
        };
      }
      break;
    }
    case 'conditional': {
      const condition = effect.condition ?? {};
      const branch = evaluateCondition(condition, state, context)
        ? effect.then
        : effect.else;
      if (branch) resolveEffect(branch, context, state);
      break;
    }
    default:
      break;
  }
}

export function resolveEffects(
  effects: EffectData[],
  context: EffectContext,
  state: HogwartsGameState,
): void {
  for (const effect of effects) resolveEffect(effect, context, state);
}
