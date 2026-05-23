import type { HogwartsGameState } from '../../engine/types';
import type { ActionGate } from '../gameSelectors';
import {
  CardFrame,
  instanceAt,
  resolveCardImage,
  resolveCardName,
} from '../components/CardFrame';
import type { InspectorKind } from '../hooks/useCardInspector';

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
  if (!player) return null;

  const topDiscard = player.discard.at(-1);
  const topDiscardInst = topDiscard ? instanceAt(G, topDiscard) : null;
  const inPlayCount = player.playArea.length;

  return (
    <section className="player-band" onClick={onZoneClick}>
      <div className="player-band-actions">
        <button
          type="button"
          className="play-all-btn"
          disabled={!heroAct.allowed || stunned}
          onClick={() => {
            if (!gateAction(heroAct.allowed, heroAct.reason)) return;
            onPlayAll();
          }}
        >
          PLAY ALL
          <kbd>Space</kbd>
        </button>
        <button
          type="button"
          className="end-turn"
          disabled={!heroAct.allowed}
          onClick={onEndTurn}
        >
          END TURN
          <kbd>E</kbd>
        </button>
      </div>

      <div className="pile-col">
        <span className="pile-label">Draw</span>
        <CardFrame kind="portrait" image="starters/CardBack.png" alt="Draw pile" className="player-deck">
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
                  onInspect(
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
            topDiscardInst ? resolveCardImage(G, topDiscardInst) : 'starters/CardBack.png'
          }
          alt="Discard"
          className={`player-discard${topDiscardInst ? ' has-card' : ''}`}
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
