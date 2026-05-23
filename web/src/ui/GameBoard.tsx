import type { BoardProps } from 'boardgame.io/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HogwartsGameState } from '../engine/types';
import {
  canAssignAttack,
  canBuyAtIndex,
  canEndTurn,
  canHeroAct,
  canPlayCard,
  getTurnGuidance,
  unassignedAttack,
} from './gameSelectors';
import { useEventHistory } from './useGameMoments';
import { EventLogDrawer } from './components/EventLogDrawer';
import { GameOverScreen } from './components/GameOverScreen';
import { ToastStack, useToasts } from './components/ToastStack';
import { TurnGuidanceStrip } from './components/TurnGuidanceStrip';
import { CardFrame, getHeroName } from './components/CardFrame';
import { useCardInspector } from './hooks/useCardInspector';
import { BoardHeader } from './zones/BoardHeader';
import { MarketZone } from './zones/MarketZone';
import { PlayerArea } from './zones/PlayerArea';
import { ThreatZone } from './zones/ThreatZone';

type GameBoardProps = BoardProps<HogwartsGameState> & {
  playerID: string;
  onMenu?: () => void;
  onRestart?: () => void;
};

export function GameBoard({ G, ctx, moves, playerID, onMenu, onRestart }: GameBoardProps) {
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [uiMode, setUiMode] = useState<'fight' | 'buy' | 'hand'>('fight');
  const { inspector, inspect, close: closeInspector } = useCardInspector();
  const { toasts, push: pushToast } = useToasts();

  const player = G.players[playerID];
  const isMyTurn = ctx.currentPlayer === playerID;
  const guidance = useMemo(
    () => getTurnGuidance(G, playerID, isMyTurn),
    [G, playerID, isMyTurn],
  );
  const logEntries = useEventHistory(G, playerID, pushToast);
  const unassigned = unassignedAttack(G, playerID);

  const gateAction = useCallback(
    (allowed: boolean, reason?: string) => {
      if (!allowed && reason) pushToast(reason, 'warn');
      return allowed;
    },
    [pushToast],
  );

  const tryPlaySelected = useCallback(() => {
    if (!selectedHand) {
      pushToast('Select a hand card first.', 'warn');
      return;
    }
    const gate = canPlayCard(G, playerID, selectedHand);
    if (!gateAction(gate.allowed, gate.reason)) return;
    moves.playCard?.(selectedHand);
    setSelectedHand(null);
  }, [G, playerID, selectedHand, moves, gateAction, pushToast]);

  const tryBuy = useCallback(
    (index: number) => {
      const gate = canBuyAtIndex(G, playerID, index);
      if (!gateAction(gate.allowed, gate.reason)) return;
      moves.buyCard?.(index);
    },
    [G, playerID, moves, gateAction],
  );

  const tryAssign = useCallback(
    (villainIndex: number, delta: number) => {
      const gate = canAssignAttack(G, playerID, delta);
      if (!gateAction(gate.allowed, gate.reason)) return;
      moves.assignAttack?.(villainIndex, delta);
    },
    [G, playerID, moves, gateAction],
  );

  const tryEndTurn = useCallback(() => {
    const gate = canEndTurn(G, playerID);
    if (!gate.allowed) {
      gateAction(false, gate.reason);
      return;
    }
    if (gate.reason && unassigned > 0) pushToast(gate.reason, 'warn');
    moves.endTurn?.();
  }, [G, playerID, moves, gateAction, pushToast, unassigned]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeInspector();
        setShowHelp(false);
        setShowLog(false);
        return;
      }
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        setShowHelp((v) => !v);
        return;
      }
      if (!isMyTurn) return;
      if (G.pendingChoice) return;

      if (e.key === ' ' && G.currentPhase === 'HERO_ACTION') {
        e.preventDefault();
        const gate = canHeroAct(G, playerID);
        if (!gateAction(gate.allowed, gate.reason)) return;
        moves.playAll?.();
        setSelectedHand(null);
      }
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        tryEndTurn();
      }
      if (e.key === 'Enter' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        tryPlaySelected();
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        tryAssign(G.focusedVillainIndex, 1);
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        tryAssign(G.focusedVillainIndex, -1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    G,
    isMyTurn,
    moves,
    playerID,
    gateAction,
    tryEndTurn,
    tryPlaySelected,
    tryAssign,
    closeInspector,
  ]);

  if (!player) {
    return <p className="loading">Waiting for player state...</p>;
  }

  const heroAct = canHeroAct(G, playerID);
  const stunned = player.isStunned;

  return (
    <div className="shell">
      <BoardHeader
        G={G}
        playerId={playerID}
        unassigned={unassigned}
        showLog={showLog}
        onMenu={onMenu}
        onHelp={() => setShowHelp(true)}
        onToggleLog={() => setShowLog((v) => !v)}
      />

      <TurnGuidanceStrip guidance={guidance} />

      {ctx.numPlayers > 1 && (
        <div className="coop-strip" aria-label="Party status">
          {Object.entries(G.players).map(([id, p]) => (
            <span
              key={id}
              className={`coop-chip${id === G.currentPlayerId ? ' active' : ''}${p.isStunned ? ' stunned' : ''}`}
            >
              {getHeroName(p.characterId)} {p.health} HP
            </span>
          ))}
        </div>
      )}

      <main className={`game-root mode-${uiMode}`}>
        <section className="board-band" onClick={() => setUiMode('fight')}>
          <ThreatZone
            G={G}
            playerId={playerID}
            isMyTurn={isMyTurn}
            onFocusVillain={(i) => {
              moves.focusVillain?.(i);
              setUiMode('fight');
            }}
            onAssign={tryAssign}
            onAttack={(i) => moves.attackVillain?.(i)}
            onInspect={inspect}
            gateAction={gateAction}
          />
          <MarketZone
            G={G}
            playerId={playerID}
            isMyTurn={isMyTurn}
            onBuy={tryBuy}
            onInspect={inspect}
            onZoneClick={() => setUiMode('buy')}
          />
        </section>

        <PlayerArea
          G={G}
          playerId={playerID}
          selectedHand={selectedHand}
          heroAct={heroAct}
          stunned={stunned}
          onSelectHand={setSelectedHand}
          onPlayAll={() => {
            moves.playAll?.();
            setSelectedHand(null);
          }}
          onEndTurn={tryEndTurn}
          onInspect={inspect}
          gateAction={gateAction}
          onZoneClick={() => setUiMode('hand')}
        />
      </main>

      {G.pendingChoice && isMyTurn && (
        <div className="choice-modal">
          <div className="choice-panel">
            <h2>Choose one</h2>
            <p className="choice-hint">Resolve this before playing more cards.</p>
            {G.pendingChoice.options.map((opt, i) => (
              <button key={i} type="button" onClick={() => moves.chooseOption?.(i)}>
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {showHelp && (
        <div className="help-modal" onClick={() => setShowHelp(false)}>
          <div className="help-panel" onClick={(e) => e.stopPropagation()}>
            <h2>Keyboard shortcuts</h2>
            <dl>
              <dt>Space</dt>
              <dd>Play all cards</dd>
              <dt>Enter / P</dt>
              <dd>Play selected hand card</dd>
              <dt>E</dt>
              <dd>End turn</dd>
              <dt>+ / −</dt>
              <dd>Assign attack to focused villain</dd>
              <dt>Esc</dt>
              <dd>Close overlay</dd>
              <dt>?</dt>
              <dd>Toggle this help</dd>
            </dl>
            <p className="help-villain-note">
              Click a hand card to select, then Enter or P to play. Double-click any card to
              inspect. Focus a villain, then use +/− to assign attacks.
            </p>
          </div>
        </div>
      )}

      <EventLogDrawer open={showLog} entries={logEntries} onClose={() => setShowLog(false)} />

      {inspector && (
        <div className="card-inspector" onClick={closeInspector}>
          <div className="card-inspector-inner" onClick={(e) => e.stopPropagation()}>
            <CardFrame kind={inspector.kind} image={inspector.image} alt={inspector.alt} />
          </div>
        </div>
      )}

      {G.isGameOver && (
        <GameOverScreen
          victory={G.isVictory}
          gameNumber={G.gameNumber}
          onMenu={() => onMenu?.()}
          onRestart={() => onRestart?.()}
        />
      )}

      <ToastStack toasts={toasts} />
    </div>
  );
}
