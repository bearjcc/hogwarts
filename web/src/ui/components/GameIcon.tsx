export type GameIconName =
  | 'hp'
  | 'attack'
  | 'gal'
  | 'help'
  | 'log'
  | 'control'
  | 'target'
  | 'warning';

const paths: Record<GameIconName, string> = {
  hp: 'M12 21c-4-4-7-7.5-7-11a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 3.5-3 7-7 11z',
  attack: 'M4 20L20 4M9 4h11v11M4 9v11',
  gal: 'M12 3v18M8 7h8M8 12h6M8 17h4',
  help: 'M12 18h.01M9.5 9a3 3 0 1 1 5.2 2.1c-.8.7-1.2 1.2-1.2 2.4v.5',
  log: 'M6 6h12v12H6zM9 10h6M9 14h4',
  control: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 5v5l4 2',
  target: 'M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  warning: 'M12 3L2 21h20L12 3zm0 8v4m0 4h.01',
};

interface GameIconProps {
  name: GameIconName;
  className?: string;
  size?: number;
  label?: string;
}

export function GameIcon({ name, className = '', size = 16, label }: GameIconProps) {
  return (
    <svg
      className={`game-icon game-icon--${name} ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <path d={paths[name]} />
    </svg>
  );
}
