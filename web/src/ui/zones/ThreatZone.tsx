import type { HogwartsGameState } from '../../engine/types';
import { CardFrame, getDarkArtImage, getLocationImage } from '../components/CardFrame';
import type { InspectorKind } from '../hooks/useCardInspector';
import { VillainStack } from './VillainStack';

interface ThreatZoneProps {
  G: HogwartsGameState;
  playerId: string;
  isMyTurn: boolean;
  onFocusVillain: (index: number) => void;
  onAssign: (index: number, delta: number) => void;
  onAttack: (index: number) => void;
  onInspect: (image: string, alt: string, kind: InspectorKind) => void;
  gateAction: (allowed: boolean, reason?: string) => boolean;
}

export function ThreatZone({
  G,
  playerId,
  isMyTurn,
  onFocusVillain,
  onAssign,
  onAttack,
  onInspect,
  gateAction,
}: ThreatZoneProps) {
  const location = G.currentLocation;
  const maxVisible = 4;
  const start = Math.max(0, G.darkArtsPlayedThisTurn.length - maxVisible);
  const visibleDarkArts = G.darkArtsPlayedThisTurn.slice(start);
  const overflow = Math.max(0, G.darkArtsPlayedThisTurn.length - maxVisible);

  return (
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
                onInspect(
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
                key={`da-${start + i}`}
                kind="dark-arts"
                image={getDarkArtImage(id)}
                alt={id}
                onDoubleClick={() => onInspect(getDarkArtImage(id), id, 'dark-arts')}
              />
            ))}
            {overflow > 0 && (
              <span className="dark-arts-overflow" aria-label={`${overflow} more dark arts cards`}>
                +{overflow}
              </span>
            )}
          </div>
        </div>
      </div>
      <VillainStack
        G={G}
        playerId={playerId}
        isMyTurn={isMyTurn}
        onFocus={onFocusVillain}
        onAssign={onAssign}
        onAttack={onAttack}
        onInspect={onInspect}
        gateAction={gateAction}
      />
    </aside>
  );
}
