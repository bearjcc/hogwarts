import type { ReactNode } from 'react';

export type GameTokenName = 'skull' | 'lightning' | 'coin' | 'heart';

const viewBox = '0 0 24 24';

const paths: Record<GameTokenName, ReactNode> = {
  skull: (
    <>
      <path
        fill="currentColor"
        d="M12 3c-3.8 0-7 2.8-7 6.5 0 2.2 1.1 4.1 2.8 5.2V17h8.4v-2.3c1.7-1.1 2.8-3 2.8-5.2C19 5.8 15.8 3 12 3zm-4.2 13.5h8.4l.6 2.5H7.2l.6-2.5zM9 19.5h6v1.5H9v-1.5z"
      />
      <circle cx="9" cy="9" r="1.2" fill="#1a1210" />
      <circle cx="15" cy="9" r="1.2" fill="#1a1210" />
    </>
  ),
  lightning: <path fill="currentColor" d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" />,
  coin: (
    <>
      <circle cx="12" cy="12" r="9" fill="currentColor" />
      <circle cx="12" cy="12" r="7" fill="none" stroke="#3a2810" strokeWidth="1.2" opacity="0.5" />
      <path
        fill="#3a2810"
        opacity="0.45"
        d="M12 7.5c2.2 0 4 1.2 4 2.7s-1.8 2.7-4 2.7-4-1.2-4-2.7 1.8-2.7 4-2.7zm0 7.8c2.8 0 5 1.4 5 3.2H7c0-1.8 2.2-3.2 5-3.2z"
      />
    </>
  ),
  heart: (
    <path
      fill="currentColor"
      d="M12 21s-6.5-4.4-8.5-8.2C1.8 9.4 3.6 5.5 7.2 5.5c2 0 3.5 1.1 4.8 2.6C13.3 6.6 14.8 5.5 16.8 5.5c3.6 0 5.4 3.9 3.7 7.3C18.5 16.6 12 21 12 21z"
    />
  ),
};

interface GameTokenProps {
  name: GameTokenName;
  size?: number;
  className?: string;
  label?: string;
}

export function GameToken({ name, size = 20, className = '', label }: GameTokenProps) {
  return (
    <svg
      className={`game-token game-token--${name} ${className}`.trim()}
      width={size}
      height={size}
      viewBox={viewBox}
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      {paths[name]}
    </svg>
  );
}
