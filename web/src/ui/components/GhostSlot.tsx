export type GhostSlotKind = 'portrait' | 'villain' | 'dark-arts';

interface GhostSlotProps {
  kind: GhostSlotKind;
  className?: string;
}

export function GhostSlot({ kind, className = '' }: GhostSlotProps) {
  return <div className={`ghost-slot ghost-slot--${kind} ${className}`.trim()} aria-hidden />;
}
