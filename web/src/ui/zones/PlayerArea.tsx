import { useCallback, useEffect, useState } from 'react';
import type { HogwartsGameState } from '../../engine/types';
import { getCardInstance } from '../../engine/gameState';
import { unassignedAttack, type ActionGate } from '../gameSelectors';
import { CardFrame, resolveCardImage, resolveCardName } from '../components/CardFrame';
import { PileDrawer, type PileKind } from '../components/PileDrawer';
import { HeroAbilityBadge } from '../components/HeroAbilityBadge';
import { ProficiencyBadge } from '../components/ProficiencyBadge';
import { ResourceMedallion } from '../components/ResourceMedallion';
import type { InspectorKind } from '../hooks/useCardInspector';
import { groupInPlayStacks } from '../utils/cardListUtils';

interface PlayerAreaProps {
  G: HogwartsGameState;
  playerId: string;
  selectedHand: string | null;
  heroAct: ActionGate;
  stunned: boolean;
  onSelectHand: (id: string | null) => void;
  onPlayAll: () => void;
  onEndTurn: () => void;
  onInspect: (image: string, alt: string, kind: InspectorKind) => void;
  gateAction: (allowed: boolean, reason?: string) => boolean;
  onZoneClick?: () => void;
}

export function PlayerArea({
  G,
  playerId,
  selectedHand,
  heroAct,
  stunned,
  onSelectHand,
  onPlayAll,
  onEndTurn,
  onInspect,
  gateAction,
  onZoneClick,
}: PlayerAreaProps) {
  const player = G.players[playerId];
  const [openPile, setOpenPile] = useState<PileKind | null>(null);

  const closePile = useCallback(() => setOpenPile(null), []);

  useEffect(() => {
    if (!openPile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closePile();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPile, closePile]);

  if (!player) return null;

  const topDiscard = player.discard.at(-1);
  const topDiscardInst = topDiscard ? getCardInstance(G, topDiscard) : null;
  const inPlayStacks = groupInPlayStacks(G, player.playArea);
  const unassigned = unassignedAttack(G, playerId);
  const galTotal = player.moneyTokens + player.moneyTokensSpentThisTurn;

  const togglePile = (kind: PileKind) => {
    setOpenPile((current) => (current === kind ? null : kind));
  };

  const pileIds = openPile === 'deck' ? player.deck : openPile === 'discard' ? player.discard : [];

  return (
    <section className="player-band" onClick={onZoneClick}>
      {openPile != null && (
        <PileDrawer
          kind={openPile}
          G={G}
          instanceIds={pileIds}
          onClose={closePile}
          onInspect={(image, alt) => onInspect(image, alt, 'portrait')}
        />
      )}

      <div className="player-mat-resources" aria-label="Spendable resources">
        <ResourceMedallion
          kind="bolt"
          x={unassigned}
          y={player.attackTokens}
          hot={unassigned > 0}
          ariaLabel={`Attack ${unassigned} of ${player.attackTokens}, ${unassigned} unassigned`}
        />
        <ResourceMedallion
          kind="coin"
          x={player.moneyTokens}
          y={galTotal}
          ariaLabel={`Influence ${player.moneyTokens} of ${galTotal}, ${player.moneyTokens} unspent`}
        />
      </div>

      <div className="player-mat-badges">
        <HeroAbilityBadge player={player} gameNumber={G.gameNumber} />
        <ProficiencyBadge player={player} />
      </div>

      <div className="player-band-actions">
        <button
          type="button"
          className="cartouche-btn cartouche-btn--play"
          disabled={!heroAct.allowed || stunned}
          onClick={(e) => {
            e.stopPropagation();
            if (!gateAction(heroAct.allowed, heroAct.reason)) return;
            onPlayAll();
          }}
        >
          PLAY ALL
          <kbd>Space</kbd>
        </button>
        <button
          type="button"
          className="cartouche-btn cartouche-btn--end"
          disabled={!heroAct.allowed}
          onClick={(e) => {
            e.stopPropagation();
            onEndTurn();
          }}
        >
          END TURN
          <kbd>E</kbd>
        </button>
      </div>

      <div className="pile-col" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`pile-face pile-face--deck${openPile === 'deck' ? ' pile-open' : ''}`}
          aria-label={`Draw pile, ${player.deck.length} cards. Click to view.`}
          onClick={() => togglePile('deck')}
        >
          <CardFrame kind="portrait" image="starters/CardBack.png" alt="" className="player-deck">
            <span className="count-badge count-badge--pile">{player.deck.length}</span>
          </CardFrame>
        </button>
      </div>

      <div className="hand-zone">
        <div
          className={`in-play-strip${inPlayStacks.length ? ' has-cards' : ''}`}
          style={{ ['--inplay-count' as string]: Math.max(1, inPlayStacks.length) }}
          aria-label="Cards in play this turn"
        >
          {inPlayStacks.map((stack) => {
            const inst = getCardInstance(G, stack.representativeId);
            if (!inst) return null;
            const image = resolveCardImage(G, inst);
            const name = resolveCardName(G, inst);
            const count = stack.instanceIds.length;
            return (
              <CardFrame
                key={stack.cardId}
                kind="portrait"
                image={image}
                alt={count > 1 ? `${name} ×${count}` : name}
                className={count > 1 ? 'in-play-stack' : undefined}
                onDoubleClick={() => onInspect(image, name, 'portrait')}
              >
                {count > 1 && <span className="stack-count">×{count}</span>}
              </CardFrame>
            );
          })}
        </div>
      </div>

      <div className="discard-col" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`pile-face pile-face--discard${topDiscardInst ? ' has-card' : ''}${openPile === 'discard' ? ' pile-open' : ''}`}
          aria-label={`Discard pile, ${player.discard.length} cards. Click to view.`}
          onClick={() => togglePile('discard')}
        >
          <CardFrame
            kind="portrait"
            image={topDiscardInst ? resolveCardImage(G, topDiscardInst) : 'starters/CardBack.png'}
            alt=""
            className="player-discard"
          >
            <span className="count-badge count-badge--pile">{player.discard.length}</span>
          </CardFrame>
        </button>
      </div>

      <div
        className="hand-row"
        style={{ ['--hand-count' as string]: Math.max(1, player.hand.length) }}
      >
        {player.hand.map((id) => {
          const inst = getCardInstance(G, id);
          if (!inst) return null;
          const image = resolveCardImage(G, inst);
          const name = resolveCardName(G, inst);
          const selected = selectedHand === id;
          return (
            <CardFrame
              key={id}
              kind="portrait"
              image={image}
              alt={name}
              selected={selected}
              onClick={() => onSelectHand(id)}
              onDoubleClick={() => onInspect(image, name, 'portrait')}
            />
          );
        })}
      </div>
    </section>
  );
}
