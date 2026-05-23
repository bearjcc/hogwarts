import type { BoardProps } from 'boardgame.io/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HogwartsGameState, VillainState } from '../engine/types';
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
import {
  CardFrame,
  getDarkArtImage,
  getHeroName,
  getLocationImage,
  getVillainImage,
  instanceAt,
  resolveCardImage,
  resolveCardName,
} from './components/CardFrame';

type GameBoardProps = BoardProps<HogwartsGameState> & {
  playerID: string;
  onMenu?: () => void;
  onRestart?: () => void;
};

type InspectorState = {
  image: string;
  alt: string;
  kind: 'portrait' | 'location' | 'villain' | 'dark-arts';
};

function villainHpAria(v: VillainState, assigned: number): string {
  const base = `${v.currentHp} of ${v.maxHp} health`;
  if (assigned <= 0) return base;
  const pending = Math.max(0, v.currentHp - assigned);
  return `${base}, pending ${pending} after assigned attacks`;
}

export function GameBoard({ G, ctx, moves, playerID, onMenu, onRestart }: GameBoardProps) {
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [inspector, setInspector] = useState<InspectorState | null>(null);
  const [uiMode, setUiMode] = useState<'fight' | 'buy' | 'hand'>('fight');
  const { toasts, push: pushToast } = useToasts();

  const player = G.players[playerID];
  const isMyTurn = ctx.currentPlayer === playerID;
  const phaseLabel = G.currentPhase.replace(/_/g, ' ');
  const guidance = useMemo(
    () => getTurnGuidance(G, playerID, isMyTurn),
    [G, playerID, isMyTurn],
  );
  const logEntries = useEventHistory(G, playerID, pushToast);
  const unassigned = unassignedAttack(G, playerID);

  const inspect = useCallback((image: string, alt: string, kind: InspectorState['kind']) => {
    setInspector({ image, alt, kind });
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

  const tryPlayCard = useCallback(
    (cardInstanceId: string) => {
      const gate = canPlayCard(G, playerID, cardInstanceId);
      if (!gateAction(gate.allowed, gate.reason)) return;
      moves.playCard?.(cardInstanceId);
      setSelectedHand(null);
    },
    [G, playerID, moves, gateAction],
  );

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
        setInspector(null);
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
        if (e.target instanceof HTMLElement && e.target.closest('.hand-row .card-tile')) return;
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
  }, [G, isMyTurn, moves, playerID, gateAction, tryEndTurn, tryPlaySelected, tryAssign]);

  if (!player) {
    return <p className="loading">Waiting for player state...</p>;
  }

  const location = G.currentLocation;
  const topDiscard = player.discard.at(-1);
  const topDiscardInst = topDiscard ? instanceAt(G, topDiscard) : null;
  const heroAct = canHeroAct(G, playerID);
  const stunned = player.isStunned;
  const maxVisibleDarkArts = 4;
  const darkArtsStart = Math.max(0, G.darkArtsPlayedThisTurn.length - maxVisibleDarkArts);
  const visibleDarkArts = G.darkArtsPlayedThisTurn.slice(darkArtsStart);
  const darkArtsOverflow = Math.max(0, G.darkArtsPlayedThisTurn.length - maxVisibleDarkArts);
  const inPlayCount = player.playArea.length;

  return (
    <div className="shell">
      <header className="top-bar">
        <div className="top-bar__left">
          <span className="phase-badge">{phaseLabel}</span>
          <span>
            Turn <strong>{G.turnNumber}</strong>
          </span>
          <span className="hero">{getHeroName(player.characterId)}</span>
          <span className="game-tag">Game {G.gameNumber}</span>
        </div>
        <div className="top-bar__center">
          <span className="stat-pill hp">{player.health} HP</span>
          <span className={`stat-pill atk${unassigned > 0 ? ' hot' : ''}`}>
            {player.attackTokens}
            {unassigned > 0 && (
              <span className="sub"> ({unassigned} unassigned)</span>
            )}
          </span>
          <span className="stat-pill gal">{player.moneyTokens} GAL</span>
          {stunned && <span className="stat-pill stun">Stunned</span>}
        </div>
        <div className="top-bar__right">
          {onMenu && (
            <button type="button" className="top-bar__menu" onClick={onMenu}>
              Menu
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowHelp(true)}
            title="Help (?)"
            aria-label="Help"
          >
            ?
          </button>
          <button
            type="button"
            className={showLog ? 'active' : ''}
            onClick={() => setShowLog((v) => !v)}
            aria-expanded={showLog}
          >
            Log
          </button>
        </div>
      </header>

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
          <aside className="threat-stack">
            <span className="corner-label">Threat</span>
            <div className="threat-escalation">
              {location && (
                <div className="location-cell">
                <CardFrame
                  kind="location"
                  image={getLocationImage(location.locationId)}
                  alt={location.locationId}
                  onDoubleClick={() =>
                    inspect(
                      getLocationImage(location.locationId),
                      location.locationId,
                      'location',
                    )
                  }
                >
                  <div className="control-overlay" aria-hidden="true">
                      {Array.from({ length: location.maxControl }).map((_, i) => (
                        <span
                          key={i}
                          className={`token${i < location.currentControl ? ' filled' : ''}${i === location.maxControl - 1 && location.currentControl >= location.maxControl - 1 ? ' urgent' : ''}`}
                        />
                      ))}
                    </div>
                  </CardFrame>
                </div>
              )}
              <div className="dark-arts-cell">
                <div className="dark-arts-strip">
                  {visibleDarkArts.map((id, i) => (
                    <CardFrame
                      key={`da-${darkArtsStart + i}`}
                      kind="dark-arts"
                      image={getDarkArtImage(id)}
                      alt={id}
                      onDoubleClick={() => inspect(getDarkArtImage(id), id, 'dark-arts')}
                    />
                  ))}
                  {darkArtsOverflow > 0 && (
                    <span
                      className="dark-arts-overflow"
                      aria-label={`${darkArtsOverflow} more dark arts cards`}
                    >
                      +{darkArtsOverflow}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="villains-section">
              <div className="villain-row">
                {G.activeVillains.map((v, i) => {
                  if (!v.isActive && v.currentHp <= 0) return null;
                  const assigned = G.attackAssignments[String(i)] ?? 0;
                  const pendingHp =
                    assigned > 0 ? Math.max(0, v.currentHp - assigned) : null;
                  const focused = G.focusedVillainIndex === i;
                  return (
                    <div
                      key={`${v.villainId}-${i}`}
                      className={`villain-slot${focused ? ' focused' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        moves.focusVillain?.(i);
                        setUiMode('fight');
                      }}
                    >
                      <CardFrame
                        kind="villain"
                        image={getVillainImage(v.villainId)}
                        alt={v.villainId}
                        onDoubleClick={() =>
                          inspect(getVillainImage(v.villainId), v.villainId, 'villain')
                        }
                      >
                        <div className="villain-overlay">
                          <div
                            className="villain-hp"
                            aria-label={villainHpAria(v, assigned)}
                          >
                            <span className="villain-hp__label">HP</span>
                            <span className="villain-hp__val">
                              {v.currentHp}/{v.maxHp}
                            </span>
                            {pendingHp !== null && (
                              <span className="villain-hp__preview">→ {pendingHp}</span>
                            )}
                          </div>
                          <div
                            className="atk-assign"
                            role="group"
                            aria-label={`${assigned} attacks assigned`}
                          >
                            <span className="atk-assign__label">Assign</span>
                            <button
                              type="button"
                              disabled={!isMyTurn}
                              aria-label="Remove assigned attack"
                              onClick={(e) => {
                                e.stopPropagation();
                                tryAssign(i, -1);
                              }}
                            >
                              −
                            </button>
                            <span
                              className={`atk-assign__val${assigned > 0 ? ' hot' : ''}`}
                            >
                              {assigned}
                            </span>
                            <button
                              type="button"
                              disabled={!isMyTurn}
                              aria-label="Add assigned attack"
                              onClick={(e) => {
                                e.stopPropagation();
                                tryAssign(i, 1);
                              }}
                            >
                              +
                            </button>
                            {assigned > 0 && (
                              <button
                                type="button"
                                className="atk-apply"
                                disabled={!isMyTurn}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!gateAction(canHeroAct(G, playerID).allowed, canHeroAct(G, playerID).reason))
                                    return;
                                  moves.attackVillain?.(i);
                                }}
                              >
                                ATK
                              </button>
                            )}
                          </div>
                        </div>
                      </CardFrame>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>

          <section className="market-zone" onClick={() => setUiMode('buy')}>
            <div className="market-rack">
              <span className="corner-label">Diagon Alley</span>
              <div className="market-body">
                <div className="market-grid">
                  {G.market.availableCards.map((slotId, i) => {
                    if (!slotId) return <div key={i} className="market-empty" />;
                    const inst = instanceAt(G, slotId);
                    if (!inst) return null;
                    const buyGate = canBuyAtIndex(G, playerID, i);
                    return (
                      <CardFrame
                        key={slotId}
                        kind="portrait"
                        image={resolveCardImage(G, inst)}
                        alt={resolveCardName(G, inst)}
                        disabled={!buyGate.allowed}
                        onClick={() => {
                          setUiMode('buy');
                          if (isMyTurn) tryBuy(i);
                        }}
                        onDoubleClick={() =>
                          inspect(
                            resolveCardImage(G, inst),
                            resolveCardName(G, inst),
                            'portrait',
                          )
                        }
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </section>

        <section className="player-band" onClick={() => setUiMode('hand')}>
          <div className="player-band-actions">
            <button
              type="button"
              className="play-all-btn"
              disabled={!heroAct.allowed || stunned}
              onClick={() => {
                if (!gateAction(heroAct.allowed, heroAct.reason)) return;
                moves.playAll?.();
                setSelectedHand(null);
              }}
            >
              PLAY ALL
            </button>
            <button
              type="button"
              className="end-turn"
              disabled={!heroAct.allowed}
              onClick={tryEndTurn}
            >
              END TURN
            </button>
          </div>

          <div className="pile-col">
            <span className="pile-label">Draw</span>
            <CardFrame
              kind="portrait"
              image="starters/CardBack.png"
              alt="Draw pile"
              className="player-deck"
            >
              <span className="count-badge">{player.deck.length}</span>
            </CardFrame>
          </div>

          <div className="hand-zone">
            <span className="in-play-label">In play</span>
            <div
              className="in-play-strip"
              style={{ ['--inplay-count' as string]: Math.max(1, inPlayCount) }}
            >
              {player.playArea.map((id) => {
                const inst = instanceAt(G, id);
                if (!inst) return null;
                return (
                  <CardFrame
                    key={id}
                    kind="portrait"
                    image={resolveCardImage(G, inst)}
                    alt={resolveCardName(G, inst)}
                    onDoubleClick={() =>
                      inspect(
                        resolveCardImage(G, inst),
                        resolveCardName(G, inst),
                        'portrait',
                      )
                    }
                  />
                );
              })}
            </div>
          </div>

          <div className="discard-col">
            <span className="pile-label">Discard</span>
            <CardFrame
              kind="portrait"
              image={
                topDiscardInst
                  ? resolveCardImage(G, topDiscardInst)
                  : 'starters/CardBack.png'
              }
              alt="Discard"
              className="player-discard"
            >
              <span className="count-badge">{player.discard.length}</span>
            </CardFrame>
          </div>

          <div
            className="hand-row"
            style={{ ['--hand-count' as string]: Math.max(1, player.hand.length) }}
          >
            {player.hand.map((id) => {
              const inst = instanceAt(G, id);
              if (!inst) return null;
              const image = resolveCardImage(G, inst);
              const name = resolveCardName(G, inst);
              const playGate = canPlayCard(G, playerID, id);
              return (
                <CardFrame
                  key={id}
                  kind="portrait"
                  image={image}
                  alt={name}
                  selected={selectedHand === id}
                  disabled={!playGate.allowed && isMyTurn}
                  onFocus={() => setSelectedHand(id)}
                  onClick={() => {
                    setUiMode('hand');
                    tryPlayCard(id);
                  }}
                  onContextMenu={() => inspect(image, name, 'portrait')}
                />
              );
            })}
          </div>
        </section>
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
              <dd>Play focused hand card</dd>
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
              Click a hand card to play, right-click to inspect. Tab focus + P also plays.
              Villain HP shows
              pending damage when assigning attacks.
            </p>
          </div>
        </div>
      )}

      <EventLogDrawer open={showLog} entries={logEntries} onClose={() => setShowLog(false)} />

      {inspector && (
        <div className="card-inspector" onClick={() => setInspector(null)}>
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
