import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../src/engine/types';
import { completeDarkArtsPhase, setupGame, startTurn } from '../src/engine/turnLogic';
import {
  canBuyAtIndex,
  canHeroAct,
  canPlayCard,
  getTurnGuidance,
  unassignedAttack,
} from '../src/ui/gameSelectors';

const PID = 'harry';

function heroActionState() {
  const G = createInitialGameState();
  setupGame(G, 1, [PID], 42);
  startTurn(G);
  completeDarkArtsPhase(G);
  return G;
}

describe('gameSelectors', () => {
  it('blocks actions when not player turn', () => {
    const G = heroActionState();
    expect(canHeroAct(G, 'ron').allowed).toBe(false);
    expect(getTurnGuidance(G, 'ron', false).headline).toMatch(/Waiting/);
  });

  it('computes unassigned attack', () => {
    const G = heroActionState();
    G.players[PID]!.attackTokens = 3;
    G.attackAssignments = { '0': 2 };

    expect(unassignedAttack(G, PID)).toBe(1);
  });

  it('reports insufficient GAL for buy', () => {
    const G = heroActionState();
    G.players[PID]!.moneyTokens = 0;

    const gate = canBuyAtIndex(G, PID, 0);
    expect(gate.allowed).toBe(false);
    expect(gate.reason).toMatch(/Need/);
  });

  it('allows play when card is in hand', () => {
    const G = heroActionState();
    const cardId = G.players[PID]!.hand[0]!;

    expect(canPlayCard(G, PID, cardId).allowed).toBe(true);
  });
});
