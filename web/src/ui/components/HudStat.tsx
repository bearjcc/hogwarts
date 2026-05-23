import type { ReactNode } from 'react';
import type { GameIconName } from './GameIcon';
import { GameIcon } from './GameIcon';

interface HudStatProps {
  icon: GameIconName;
  value: ReactNode;
  sub?: ReactNode;
  variant?: 'hp' | 'atk' | 'gal' | 'stun';
  hot?: boolean;
}

export function HudStat({ icon, value, sub, variant = 'hp', hot }: HudStatProps) {
  return (
    <span className={`hud-stat hud-stat--${variant}${hot ? ' hot' : ''}`}>
      <GameIcon name={icon} size={14} />
      <span className="hud-stat__val">{value}</span>
      {sub != null && <span className="hud-stat__sub">{sub}</span>}
    </span>
  );
}
