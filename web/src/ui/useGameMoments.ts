import { useEffect, useRef, useState } from 'react';
import type { HogwartsGameState } from '../engine/types';
import type { LogEntry } from './gameSelectors';
import { buildTurnLog } from './gameSelectors';

export function useEventHistory(
  G: HogwartsGameState,
  playerId: string,
  pushToast: (msg: string, kind?: 'info' | 'warn' | 'error') => void,
): LogEntry[] {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const prevRef = useRef<{
    turn: number;
    darkArts: string;
    playCount: number;
    gal: number;
    atk: number;
    isGameOver: boolean;
    hadChoice: boolean;
    stunned: boolean;
  } | null>(null);

  useEffect(() => {
    const player = G.players[playerId];
    const snapshot = {
      turn: G.turnNumber,
      darkArts: G.darkArtsPlayedThisTurn.join(','),
      playCount: player?.playArea.length ?? 0,
      gal: player?.moneyTokens ?? 0,
      atk: player?.attackTokens ?? 0,
      isGameOver: G.isGameOver,
      hadChoice: Boolean(G.pendingChoice),
      stunned: player?.isStunned ?? false,
    };

    const prev = prevRef.current;
    if (prev) {
      if (snapshot.turn > prev.turn) {
        pushToast(`Turn ${snapshot.turn} started`, 'info');
      }
      if (snapshot.darkArts !== prev.darkArts && G.darkArtsPlayedThisTurn.length > 0) {
        pushToast(`Dark Arts: ${G.darkArtsPlayedThisTurn.join(', ')}`, 'warn');
      }
      if (snapshot.playCount > prev.playCount) {
        pushToast('Card played', 'info');
      }
      if (snapshot.gal < prev.gal && snapshot.playCount === prev.playCount) {
        pushToast('Card purchased', 'info');
      }
      if (snapshot.atk > prev.atk) {
        pushToast(`+${snapshot.atk - prev.atk} attack`, 'info');
      }
      if (snapshot.hadChoice && !prev.hadChoice) {
        pushToast('Choice required', 'warn');
      }
      if (snapshot.isGameOver && !prev.isGameOver) {
        pushToast(G.isVictory ? 'Victory!' : 'Defeat', G.isVictory ? 'info' : 'error');
      }
      if (snapshot.stunned && snapshot.turn > prev.turn) {
        pushToast('Stunned — cannot play cards', 'warn');
      }
    }

    prevRef.current = snapshot;
    setEntries(buildTurnLog(G, playerId));
  }, [G, playerId, pushToast]);

  return entries;
}
