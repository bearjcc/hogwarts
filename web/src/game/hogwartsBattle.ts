import type { Game } from 'boardgame.io';
import type { HogwartsGameState } from '../engine/types';
import { createInitialGameState } from '../engine/types';
import {
  attackVillainWithAmount,
  buyCard,
  endTurn as runCleanup,
  playCard,
  resolveChoice,
  setupGame,
  startTurn,
} from '../engine/turnLogic';

const DEFAULT_HEROES = ['harry', 'ron', 'hermione', 'neville'];

export interface HogwartsSetupData {
  gameNumber?: number;
  seed?: number;
}

export const HogwartsBattle: Game<HogwartsGameState> = {
  name: 'hogwarts-battle',
  minPlayers: 1,
  maxPlayers: 4,

  setup: ({ ctx }, setupData?: HogwartsSetupData) => {
    const state = createInitialGameState();
    const gameNumber = setupData?.gameNumber ?? 1;
    const numPlayers = ctx.numPlayers;
    const heroIds = DEFAULT_HEROES.slice(0, numPlayers);
    const playerKeys = Array.from({ length: numPlayers }, (_, i) => String(i));

    setupGame(state, gameNumber, heroIds, setupData?.seed);

    const remapped: HogwartsGameState['players'] = {};
    for (let i = 0; i < playerKeys.length; i += 1) {
      const key = playerKeys[i]!;
      const heroId = heroIds[i]!;
      const src = state.players[heroId];
      if (src) {
        remapped[key] = { ...src, characterId: heroId };
      }
    }
    state.players = remapped;
    state.turnOrder = playerKeys;
    state.currentPlayerId = '0';

    return state;
  },

  moves: {
    playCard: ({ G, playerID }, cardInstanceId: string) => {
      if (G.currentPlayerId !== playerID) return;
      playCard(G, playerID, cardInstanceId);
    },
    buyCard: ({ G, playerID }, marketIndex: number) => {
      if (G.currentPlayerId !== playerID) return;
      buyCard(G, playerID, marketIndex);
    },
    attackVillain: ({ G, playerID }, villainIndex: number, amount?: number) => {
      if (G.currentPlayerId !== playerID) return;
      const assigned = G.attackAssignments[String(villainIndex)] ?? 0;
      const dmg = amount ?? assigned;
      if (dmg > 0) {
        attackVillainWithAmount(G, playerID, villainIndex, dmg);
        G.attackAssignments[String(villainIndex)] = 0;
      }
    },
    assignAttack: ({ G, playerID }, villainIndex: number, delta: number) => {
      if (G.currentPlayerId !== playerID) return;
      const key = String(villainIndex);
      const player = G.players[playerID];
      const pool = player?.attackTokens ?? 0;
      const totalAssigned = Object.values(G.attackAssignments).reduce((a, b) => a + b, 0);
      const unassigned = pool - totalAssigned;
      const current = G.attackAssignments[key] ?? 0;
      if (delta > 0 && unassigned <= 0) return;
      G.attackAssignments[key] = Math.max(0, current + delta);
      G.focusedVillainIndex = villainIndex;
    },
    focusVillain: ({ G }, villainIndex: number) => {
      G.focusedVillainIndex = villainIndex;
    },
    endTurn: ({ G, playerID, events }) => {
      if (G.currentPlayerId !== playerID) return;
      if (G.currentPhase !== 'HERO_ACTION') return;
      runCleanup(G);
      if (!G.isGameOver) events.endTurn?.();
    },
    chooseOption: ({ G, playerID }, optionIndex: number) => {
      if (G.currentPlayerId !== playerID) return;
      resolveChoice(G, optionIndex);
    },
    playAll: ({ G, playerID }) => {
      if (G.currentPlayerId !== playerID) return;
      const player = G.players[playerID];
      if (!player) return;
      const handCopy = [...player.hand];
      for (const cardId of handCopy) {
        playCard(G, playerID, cardId);
        if (G.pendingChoice) break;
      }
    },
  },

  turn: {
    order: {
      first: () => 0,
      next: ({ ctx }) => (ctx.playOrderPos + 1) % ctx.numPlayers,
    },
    onBegin: ({ G, ctx }) => {
      G.currentPlayerId = ctx.currentPlayer;
      startTurn(G);
    },
  },

  endIf: ({ G }) => {
    if (G.isGameOver) {
      return { winner: G.isVictory ? 'heroes' : 'villains' };
    }
    return undefined;
  },
};

export default HogwartsBattle;
