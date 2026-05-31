import type { HogwartsGameState } from '../../engine/types';
import { getCardInstance } from '../../engine/gameState';
import { canBuyAtIndex } from '../gameSelectors';
import { CardFrame, resolveCardImage, resolveCardName } from '../components/CardFrame';
import { GhostSlot } from '../components/GhostSlot';
import type { InspectorKind } from '../hooks/useCardInspector';

interface MarketZoneProps {
  G: HogwartsGameState;
  playerId: string;
  isMyTurn: boolean;
  onBuy: (index: number) => void;
  onInspect: (image: string, alt: string, kind: InspectorKind) => void;
  onZoneClick?: () => void;
}

export function MarketZone({
  G,
  playerId,
  isMyTurn,
  onBuy,
  onInspect,
  onZoneClick,
}: MarketZoneProps) {
  const slots = G.market.availableCards;
  const slotCount = Math.max(G.marketSpaces, slots.length);

  return (
    <section className="market-zone" onClick={onZoneClick} aria-label="Hogwarts market">
      <div className="market-rack">
        <div className="market-body">
          <div className="market-grid">
            {Array.from({ length: slotCount }, (_, i) => {
              const slotId = slots[i];
              if (!slotId) {
                return <GhostSlot key={`ghost-${i}`} kind="portrait" className="market-ghost" />;
              }
              const inst = getCardInstance(G, slotId);
              if (!inst) {
                return <GhostSlot key={`ghost-${i}`} kind="portrait" className="market-ghost" />;
              }
              const buyGate = canBuyAtIndex(G, playerId, i);
              return (
                <CardFrame
                  key={slotId}
                  kind="portrait"
                  image={resolveCardImage(G, inst)}
                  alt={resolveCardName(G, inst)}
                  disabled={!buyGate.allowed}
                  onClick={() => {
                    if (isMyTurn) onBuy(i);
                  }}
                  onDoubleClick={() =>
                    onInspect(resolveCardImage(G, inst), resolveCardName(G, inst), 'portrait')
                  }
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
