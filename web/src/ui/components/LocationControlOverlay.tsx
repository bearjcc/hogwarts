import type { LocationState } from '../../engine/types';
import { getLocation } from '../../engine/dataManager';
import { GameToken } from './GameToken';

interface LocationControlOverlayProps {
  location: LocationState;
}

export function LocationControlOverlay({ location }: LocationControlOverlayProps) {
  const { currentControl, maxControl } = location;
  const isFull = maxControl > 0 && currentControl >= maxControl;
  const locData = getLocation(location.locationId);
  const name = locData?.name ?? location.locationId;

  return (
    <div
      className={`location-control-overlay${isFull ? ' location-control-overlay--full' : ''}`}
      aria-hidden="true"
    >
      <span className="location-control-overlay__name">{name}</span>
      <div className="location-control-overlay__tokens">
        {Array.from({ length: maxControl }, (_, i) => (
          <GameToken
            key={i}
            name="skull"
            size={12}
            className={i < currentControl ? 'filled' : ''}
          />
        ))}
      </div>
      <span className="location-control-overlay__control-text">
        Control {currentControl}/{maxControl}
      </span>
    </div>
  );
}
