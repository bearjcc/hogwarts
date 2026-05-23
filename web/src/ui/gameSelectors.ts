import { getCard } from '../engine/dataManager';
import { getCardInstance } from '../engine/gameState';
import type { HogwartsGameState } from '../engine/types';
import { getHeroName } from './components/CardFrame';

export function unassignedAttack(G: HogwartsGameState, playerId: string): number {
  const player = G.players[playerId];
  if (!player) return 0;
  const assigned = Object.values(G.attackAssignments).reduce((a, b) => a + b, 0);
  return Math.max(0, player.attackTokens - assigned);
}

export function totalAssignedAttack(G: HogwartsGameState): number {
  return Object.values(G.attackAssignments).reduce((a, b) => a + b, 0);
}

export interface ActionGate {
  allowed: boolean;
  reason?: string;
}

export function canHeroAct(G: HogwartsGameState, playerId: string): ActionGate {
  if (G.isGameOver) return { allowed: false, reason: 'Game over.' };
  if (G.currentPlayerId !== playerId) return { allowed: false, reason: 'Not your turn.' };
  if (G.currentPhase !== 'HERO_ACTION') return { allowed: false, reason: 'Hero action only.' };
  if (G.pendingChoice) return { allowed: false, reason: 'Resolve the choice first.' };
  return { allowed: true };
}

export function canPlayCard(
  G: HogwartsGameState,
  playerId: string,
  cardInstanceId: string,
): ActionGate {
  const gate = canHeroAct(G, playerId);
  if (!gate.allowed) return gate;
  const player = G.players[playerId];
  if (!player?.hand.includes(cardInstanceId)) {
    return { allowed: false, reason: 'Card not in hand.' };
  }
  return { allowed: true };
}

export function canBuyAtIndex(
  G: HogwartsGameState,
  playerId: string,
  marketIndex: number,
): ActionGate {
  const gate = canHeroAct(G, playerId);
  if (!gate.allowed) return gate;
  const player = G.players[playerId];
  const slotId = G.market.availableCards[marketIndex];
  if (!slotId || !player) return { allowed: false, reason: 'No card in that slot.' };
  const inst = getCardInstance(G, slotId);
  if (!inst) return { allowed: false, reason: 'No card in that slot.' };
  const cost = getCard(inst.cardId)?.cost ?? 0;
  if (player.moneyTokens < cost) {
    return {
      allowed: false,
      reason: `Need ${cost} GAL (have ${player.moneyTokens}).`,
    };
  }
  return { allowed: true };
}

export function canAssignAttack(
  G: HogwartsGameState,
  playerId: string,
  delta: number,
): ActionGate {
  const gate = canHeroAct(G, playerId);
  if (!gate.allowed) return gate;
  if (delta > 0 && unassignedAttack(G, playerId) <= 0) {
    return { allowed: false, reason: 'No attack left to assign.' };
  }
  return { allowed: true };
}

export function canEndTurn(G: HogwartsGameState, playerId: string): ActionGate {
  const gate = canHeroAct(G, playerId);
  if (!gate.allowed) return gate;
  const left = unassignedAttack(G, playerId);
  if (left > 0) {
    return {
      allowed: true,
      reason: `${left} attack unassigned — you can still end turn.`,
    };
  }
  return { allowed: true };
}

export interface TurnGuidance {
  headline: string;
  detail: string;
  urgency: 'normal' | 'warn' | 'blocked';
}

export function getTurnGuidance(
  G: HogwartsGameState,
  playerId: string,
  isMyTurn: boolean,
): TurnGuidance {
  if (G.isGameOver) {
    return {
      headline: G.isVictory ? 'Victory' : 'Defeat',
      detail: G.isVictory
        ? 'All villains defeated.'
        : 'The location fell to villain control.',
      urgency: 'normal',
    };
  }

  if (!isMyTurn) {
    const active = G.players[G.currentPlayerId];
    const name = active ? getHeroName(active.characterId) : `Player ${G.currentPlayerId}`;
    return {
      headline: `Waiting for ${name}`,
      detail: 'Review the board while they take their hero action.',
      urgency: 'normal',
    };
  }

  if (G.pendingChoice) {
    return {
      headline: 'Choice required',
      detail: 'Pick an option to continue your turn.',
      urgency: 'blocked',
    };
  }

  if (G.currentPhase !== 'HERO_ACTION') {
    return {
      headline: G.currentPhase.replace(/_/g, ' ').toLowerCase(),
      detail: 'Resolving turn setup…',
      urgency: 'normal',
    };
  }

  const player = G.players[playerId];
  const stunned = player?.isStunned;
  const unassigned = unassignedAttack(G, playerId);

  if (stunned) {
    return {
      headline: 'Stunned',
      detail: 'You cannot play cards this turn. End turn when ready.',
      urgency: 'warn',
    };
  }

  if (unassigned > 0) {
    return {
      headline: 'Assign attack',
      detail: `${unassigned} attack unassigned — focus a villain and use +/− or End Turn.`,
      urgency: 'warn',
    };
  }

  return {
    headline: 'Hero action',
    detail: 'Play cards, assign attack to villains, buy from Diagon Alley — any order.',
    urgency: 'normal',
  };
}

export interface LogEntry {
  id: string;
  turn: number;
  text: string;
  kind: 'info' | 'threat' | 'action' | 'buy' | 'combat';
}

export function buildTurnLog(G: HogwartsGameState, playerId: string): LogEntry[] {
  const entries: LogEntry[] = [];
  const turn = G.turnNumber;
  const player = G.players[playerId];

  entries.push({
    id: `t${turn}-phase`,
    turn,
    text: `Turn ${turn} — ${G.currentPhase.replace(/_/g, ' ')}`,
    kind: 'info',
  });

  if (G.darkArtsPlayedThisTurn.length > 0) {
    entries.push({
      id: `t${turn}-da`,
      turn,
      text: `Dark Arts: ${G.darkArtsPlayedThisTurn.join(', ')}`,
      kind: 'threat',
    });
  }

  if (player) {
    if (player.playArea.length > 0) {
      entries.push({
        id: `t${turn}-play`,
        turn,
        text: `${player.playArea.length} card(s) in play`,
        kind: 'action',
      });
    }
    entries.push({
      id: `t${turn}-res`,
      turn,
      text: `${player.attackTokens} ATK · ${player.moneyTokens} GAL · ${player.health} HP`,
      kind: 'info',
    });
  }

  const assigned = totalAssignedAttack(G);
  if (assigned > 0) {
    entries.push({
      id: `t${turn}-atk`,
      turn,
      text: `${assigned} attack assigned to villains`,
      kind: 'combat',
    });
  }

  G.activeVillains.forEach((v, i) => {
    if (v.isActive && v.currentHp > 0) {
      entries.push({
        id: `t${turn}-v${i}`,
        turn,
        text: `${v.villainId}: ${v.currentHp}/${v.maxHp} HP`,
        kind: 'threat',
      });
    }
  });

  if (G.currentLocation) {
    const loc = G.currentLocation;
    entries.push({
      id: `t${turn}-loc`,
      turn,
      text: `Location control ${loc.currentControl}/${loc.maxControl}`,
      kind: 'threat',
    });
  }

  return entries;
}
