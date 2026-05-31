import type { BoardProps } from 'boardgame.io/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { CardFrame } from './components/CardFrame';
import { useCardInspector } from './hooks/useCardInspector';
import { AllyPeekPanel } from './components/AllyPeekPanel';
import { BoardHeader } from './zones/BoardHeader';
import { MarketZone } from './zones/MarketZone';
import { PlayerArea } from './zones/PlayerArea';
import { ThreatZone } from './zones/ThreatZone';

type GameBoardProps = BoardProps<HogwartsGameState> & {
  playerID: string;
  onMenu?: () => void;
  onRestart?: () => void;
  onNextGame?: () => void;
};

export function GameBoard({
  G,
  ctx,
  moves,
  playerID,
  onMenu,
  onRestart,
  onNextGame,
}: GameBoardProps) {
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [uiMode, setUiMode] = useState<'fight' | 'buy' | 'hand'>('fight');
  const [peekedPlayerId, setPeekedPlayerId] = useState<string | null>(null);
  const { inspector, inspect, close: closeInspector } = useCardInspector();
  const { toasts, push: pushToast } = useToasts();
  const choiceModalRef = useRef<HTMLDivElement>(null);

  const player = G.players[playerID];
  const isMyTurn = ctx.currentPlayer === playerID;
  const guidance = useMemo(() => getTurnGuidance(G, playerID, isMyTurn), [G, playerID, isMyTurn]);
  const logEntries = useEventHistory(G, playerID, pushToast);
  const unassigned = unassignedAttack(G, G.currentPlayerId);
  const peekedPlayer = peekedPlayerId ? G.players[peekedPlayerId] : null;

  // Auto-reveal dark arts cards one at a time so the UI can render between reveals.
  useEffect(() => {
    if (G.darkArtsRemainingToReveal > 0) {
      const timer = setTimeout(() => {
        moves.revealDarkArts?.();
      }, 300);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [G.darkArtsRemainingToReveal, G.turnNumber, moves]);

  const closePeek = useCallback(() => setPeekedPlayerId(null), []);

  const handleAllyClick = useCallback((id: string) => {
    setPeekedPlayerId((current) => (current === id ? null : id));
  }, []);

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
        closePeek();
        return;
      }
      if (peekedPlayerId) return;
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
    closePeek,
    peekedPlayerId,
  ]);

  // Focus trap for choice modal
  useEffect(() => {
    const isOpen = G.pendingChoice && isMyTurn;
    if (!isOpen) return;

    const modal = choiceModalRef.current;
    if (!modal) return;

    const focusableSelector =
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

    // Move focus to first focusable element on open
    const firstFocusable = modal.querySelector<HTMLElement>(focusableSelector);
    firstFocusable?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;

      const focusable = modal.querySelectorAll<HTMLElement>(focusableSelector);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    modal.addEventListener('keydown', onKeyDown);
    return () => modal.removeEventListener('keydown', onKeyDown);
  }, [G.pendingChoice, isMyTurn]);

  if (!player) {
    return <p className="loading">Waiting for player state...</p>;
  }

  const heroAct = canHeroAct(G, playerID);
  const stunned = player.isStunned;

  return (
    <div className="shell">
      <BoardHeader
        G={G}
        numPlayers={ctx.numPlayers}
        showLog={showLog}
        peekedPlayerId={peekedPlayerId}
        onMenu={onMenu}
        onHelp={() => setShowHelp(true)}
        onToggleLog={() => setShowLog((v) => !v)}
        onAllyClick={handleAllyClick}
      />

      {peekedPlayer && (
        <AllyPeekPanel
          G={G}
          player={peekedPlayer}
          open={peekedPlayerId != null}
          onClose={closePeek}
        />
      )}

      {guidance.urgency === 'blocked' && <TurnGuidanceStrip guidance={guidance} />}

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
        <div className="choice-modal" ref={choiceModalRef}>
          <div className="choice-panel" role="dialog" aria-modal="true" aria-label="Choose one">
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
              inspect. Click draw pile or discard to browse cards. Focus a villain, then use +/− to
              assign attacks.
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
          numPlayers={ctx.numPlayers}
          onMenu={() => onMenu?.()}
          onRestart={() => onRestart?.()}
          onNextGame={() => onNextGame?.()}
        />
      )}

      <ToastStack toasts={toasts} />
    </div>
  );
}
