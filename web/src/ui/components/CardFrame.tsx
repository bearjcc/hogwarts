import { cardImageUrl } from '../../assets/images';
import type { CardInstance, HogwartsGameState } from '../../engine/types';
import { getCard, getDarkArt, getHero, getLocation, getVillain } from '../../engine/dataManager';
import { getCardInstance } from '../../engine/gameState';

interface CardFrameProps {
  image: string;
  alt?: string;
  kind?: 'portrait' | 'location' | 'villain' | 'dark-arts';
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onContextMenu?: () => void;
  onFocus?: () => void;
  children?: React.ReactNode;
  className?: string;
}

export function CardFrame({
  image,
  alt = '',
  kind = 'portrait',
  selected,
  disabled,
  onClick,
  onDoubleClick,
  onContextMenu,
  onFocus,
  children,
  className = '',
}: CardFrameProps) {
  const selectedClass = selected ? ' selected' : '';
  const disabledClass = disabled ? ' disabled' : '';
  const tileClass =
    `card-tile${selectedClass}${disabledClass}${onClick || onDoubleClick || onContextMenu ? ' card-btn' : ''}`.trim();
  const handleContextMenu = onContextMenu
    ? (e: React.MouseEvent) => {
        e.preventDefault();
        onContextMenu();
      }
    : undefined;
  const clickHandler = disabled ? undefined : onClick;
  const doubleClickHandler = disabled ? undefined : onDoubleClick;
  const blocksAllInput = disabled && !onContextMenu;
  const inner = (
    <div className={`card-frame card-frame--${kind} ${className}`.trim()}>
      <div className="card-art">
        <img src={cardImageUrl(image)} alt={alt} loading="lazy" decoding="async" />
      </div>
      {children}
    </div>
  );

  if ((onClick || onDoubleClick || onContextMenu) && !children) {
    return (
      <button
        type="button"
        className={tileClass}
        disabled={blocksAllInput}
        aria-disabled={disabled || undefined}
        onClick={clickHandler}
        onDoubleClick={doubleClickHandler}
        onContextMenu={handleContextMenu}
        onFocus={disabled ? undefined : onFocus}
      >
        {inner}
      </button>
    );
  }

  if (onClick || onDoubleClick || onContextMenu) {
    return (
      <div
        className={tileClass}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        onClick={clickHandler}
        onDoubleClick={doubleClickHandler}
        onContextMenu={handleContextMenu}
        onFocus={disabled ? undefined : onFocus}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Enter' && onClick) onClick();
        }}
      >
        {inner}
      </div>
    );
  }

  return <div className={tileClass}>{inner}</div>;
}

export function resolveCardImage(_state: HogwartsGameState, instance: CardInstance): string {
  const card = getCard(instance.cardId);
  return card?.image ?? `starters/${instance.cardId}.jpg`;
}

export function resolveCardName(_state: HogwartsGameState, instance: CardInstance): string {
  return getCard(instance.cardId)?.name ?? instance.cardId;
}

export function getVillainImage(villainId: string): string {
  return getVillain(villainId)?.image ?? `villains/${villainId}.jpg`;
}

export function getLocationImage(locationId: string): string {
  return getLocation(locationId)?.image ?? `locations/${locationId}.jpg`;
}

export function getDarkArtImage(darkArtId: string): string {
  return getDarkArt(darkArtId)?.image ?? `darkarts/${darkArtId}.jpg`;
}

export function getHeroName(heroId: string): string {
  return getHero(heroId)?.name ?? heroId;
}

export function instanceAt(state: HogwartsGameState, instanceId: string): CardInstance | null {
  return getCardInstance(state, instanceId);
}
