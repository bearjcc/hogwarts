import type { BoardProps } from 'boardgame.io/react';
import { useCallback, useEffect, useState } from 'react';
import type { HogwartsGameState } from '../engine/types';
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
};

export function GameBoard({ G, ctx, moves, playerID }: GameBoardProps) {
  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [inspector, setInspector] = useState<{ image: string; alt: string } | null>(null);
  const [uiMode, setUiMode] = useState<'fight' | 'buy' | 'hand'>('fight');

  const player = G.players[playerID];
  const isMyTurn = ctx.currentPlayer === playerID;
  const phaseLabel = G.currentPhase.replace('_', ' ');

  const unassignedAttack = Math.max(
    0,
    (player?.attackTokens ?? 0) -
      Object.values(G.attackAssignments).reduce((a, b) => a + b, 0),
  );

  const inspect = useCallback((image: string, alt: string) => {
    setInspector({ image, alt });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isMyTurn) return;
      if (e.key === ' ' && G.currentPhase === 'HERO_ACTION') {
        e.preventDefault();
        moves.playAll?.();
      }
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        moves.endTurn?.();
      }
      if (e.key === '+' || e.key === '=') {
        moves.assignAttack?.(G.focusedVillainIndex, 1);
      }
      if (e.key === '-') {
        moves.assignAttack?.(G.focusedVillainIndex, -1);
      }
      if (e.key === 'Escape') {
        setInspector(null);
        setShowHelp(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [G, isMyTurn, moves]);

  if (!player) {
    return <p className="loading">Waiting for player state...</p>;
  }

  const location = G.currentLocation;
  const topDiscard = player.discard.at(-1);
  const topDiscardInst = topDiscard ? instanceAt(G, topDiscard) : null;

  return (
    <div className="shell">
      <header className="top-bar">
        <div className="top-bar__left">
          <span className="phase-badge">{phaseLabel}</span>
          <span>
            Turn <strong>{G.turnNumber}</strong>
          </span>
          <span className="hero">{getHeroName(player.characterId)}</span>
          {!isMyTurn && <span className="waiting"> (waiting)</span>}
        </div>
        <div className="top-bar__center">
          <span className="stat-pill hp">{player.health} HP</span>
          <span className={`stat-pill atk${unassignedAttack > 0 ? ' hot' : ''}`}>
            {player.attackTokens}
            {unassignedAttack > 0 && (
              <span className="sub"> ({unassignedAttack} unassigned)</span>
            )}
          </span>
          <span className="stat-pill gal">{player.moneyTokens} GAL</span>
        </div>
        <div className="top-bar__right">
          <button type="button" className="icon-btn" onClick={() => setShowHelp(true)} title="Help">
            ?
          </button>
          <button type="button" onClick={() => setShowLog((v) => !v)}>
            Log
          </button>
        </div>
      </header>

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
                      inspect(getLocationImage(location.locationId), location.locationId)
                    }
                  >
                    <div className="control-overlay" aria-hidden="true">
                      {Array.from({ length: location.maxControl }).map((_, i) => (
                        <span
                          key={i}
                          className={`token${i < location.currentControl ? ' filled' : ''}`}
                        />
                      ))}
                    </div>
                  </CardFrame>
                </div>
              )}
              <div className="dark-arts-cell">
                <div className="dark-arts-strip">
                  {G.darkArtsPlayedThisTurn.map((id) => (
                    <CardFrame
                      key={id}
                      kind="dark-arts"
                      image={getDarkArtImage(id)}
                      alt={id}
                      onDoubleClick={() => inspect(getDarkArtImage(id), id)}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="villains-section">
              <div className="villain-stack">
                {G.activeVillains.map((v, i) => {
                  if (!v.isActive && v.currentHp <= 0) return null;
                  const assigned = G.attackAssignments[String(i)] ?? 0;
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
                          inspect(getVillainImage(v.villainId), v.villainId)
                        }
                      >
                        <div className="atk-assign">
                          <button
                            type="button"
                            disabled={!isMyTurn}
                            onClick={(e) => {
                              e.stopPropagation();
                              moves.assignAttack?.(i, -1);
                            }}
                          >
                            −
                          </button>
                          <span>{assigned}</span>
                          <button
                            type="button"
                            disabled={!isMyTurn}
                            onClick={(e) => {
                              e.stopPropagation();
                              moves.assignAttack?.(i, 1);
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
                                moves.attackVillain?.(i);
                              }}
                            >
                              ATK
                            </button>
                          )}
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
                    return (
                      <CardFrame
                        key={slotId}
                        kind="portrait"
                        image={resolveCardImage(G, inst)}
                        alt={resolveCardName(G, inst)}
                        onClick={() => isMyTurn && moves.buyCard?.(i)}
                        onDoubleClick={() =>
                          inspect(resolveCardImage(G, inst), resolveCardName(G, inst))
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
              disabled={!isMyTurn}
              onClick={() => moves.playAll?.()}
            >
              PLAY ALL
            </button>
            <button
              type="button"
              className="end-turn"
              disabled={!isMyTurn}
              onClick={() => moves.endTurn?.()}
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
            <div className="in-play-strip">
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
                      inspect(resolveCardImage(G, inst), resolveCardName(G, inst))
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

          <div className="hand-row">
            {player.hand.map((id) => {
              const inst = instanceAt(G, id);
              if (!inst) return null;
              const image = resolveCardImage(G, inst);
              const name = resolveCardName(G, inst);
              return (
                <CardFrame
                  key={id}
                  kind="portrait"
                  image={image}
                  alt={name}
                  selected={selectedHand === id}
                  onClick={() => {
                    setSelectedHand(id);
                    if (isMyTurn) moves.playCard?.(id);
                  }}
                  onDoubleClick={() => inspect(image, name)}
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
              <dt>E</dt>
              <dd>End turn</dd>
              <dt>+ / −</dt>
              <dd>Assign attack to focused villain</dd>
              <dt>Double-click</dt>
              <dd>Inspect card</dd>
              <dt>Esc</dt>
              <dd>Close panels</dd>
            </dl>
          </div>
        </div>
      )}

      {showLog && (
        <div className="log-panel">
          <p>
            Turn {G.turnNumber} — {phaseLabel}
          </p>
          <p>Dark Arts: {G.darkArtsPlayedThisTurn.join(', ') || 'none'}</p>
        </div>
      )}

      {inspector && (
        <div className="card-inspector" onClick={() => setInspector(null)}>
          <div className="card-inspector-inner" onClick={(e) => e.stopPropagation()}>
            <CardFrame kind="portrait" image={inspector.image} alt={inspector.alt} />
          </div>
        </div>
      )}

      {G.isGameOver && (
        <div className="game-over">{G.isVictory ? 'Heroes win!' : 'Villains win!'}</div>
      )}
    </div>
  );
}
