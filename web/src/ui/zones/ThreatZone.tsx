import type { CSSProperties } from 'react';
import type { HogwartsGameState } from '../../engine/types';
import { CardFrame, getDarkArtImage, getLocationImage } from '../components/CardFrame';
import { getLocation } from '../../engine/dataManager';
import { GhostSlot } from '../components/GhostSlot';
import { LocationControlOverlay } from '../components/LocationControlOverlay';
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

  const locationName = location
    ? (getLocation(location.locationId)?.name ?? location.locationId)
    : '';
  const control = location?.currentControl ?? 0;
  const maxControl = location?.maxControl ?? 0;

  return (
    <aside className="threat-stack" aria-label="Threat board">
      <div className="threat-board">
        <div className="threat-escalation-column">
          {location && (
            <div
              className="location-slot"
              aria-label={`${locationName}, control ${control} of ${maxControl}`}
            >
              <CardFrame
                kind="location"
                image={getLocationImage(location.locationId)}
                alt={locationName}
                onDoubleClick={() =>
                  onInspect(getLocationImage(location.locationId), locationName, 'location')
                }
              >
                <LocationControlOverlay location={location} />
              </CardFrame>
            </div>
          )}
          <div className="dark-arts-column">
            <div
              className="dark-arts-stack"
              aria-label="Dark Arts events this turn"
              style={
                {
                  '--da-stack-count': Math.max(visibleDarkArts.length, 1),
                } as CSSProperties
              }
            >
              {visibleDarkArts.length === 0 && <GhostSlot kind="dark-arts" />}
              {visibleDarkArts.map((id, i) => (
                <div
                  key={`da-${start + i}`}
                  className="dark-arts-stack__item"
                  style={{ '--da-index': i, zIndex: i + 1 } as CSSProperties}
                >
                  <CardFrame
                    kind="dark-arts"
                    image={getDarkArtImage(id)}
                    alt={id}
                    onDoubleClick={() => onInspect(getDarkArtImage(id), id, 'dark-arts')}
                  />
                </div>
              ))}
              {overflow > 0 && (
                <span
                  className="dark-arts-overflow"
                  aria-label={`${overflow} more dark arts cards`}
                >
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
      </div>
    </aside>
  );
}
