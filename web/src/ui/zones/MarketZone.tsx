import type { HogwartsGameState } from '../../engine/types';
import { canBuyAtIndex } from '../gameSelectors';
import {
  CardFrame,
  instanceAt,
  resolveCardImage,
  resolveCardName,
} from '../components/CardFrame';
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
  return (
    <section className="market-zone" onClick={onZoneClick}>
      <div className="market-rack">
        <span className="corner-label">Diagon Alley</span>
        <div className="market-body">
          <div className="market-grid">
            {G.market.availableCards.map((slotId, i) => {
              if (!slotId) return <div key={i} className="market-empty" />;
              const inst = instanceAt(G, slotId);
              if (!inst) return null;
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
      </div>
    </section>
  );
}
