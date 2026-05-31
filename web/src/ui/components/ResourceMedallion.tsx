export type ResourceMedallionKind = 'bolt' | 'coin' | 'heart';

interface ResourceMedallionProps {
  kind: ResourceMedallionKind;
  x: number;
  y: number;
  hot?: boolean;
  ariaLabel: string;
  className?: string;
}

export function ResourceMedallion({
  kind,
  x,
  y,
  hot,
  ariaLabel,
  className = '',
}: ResourceMedallionProps) {
  const kindClass = kind === 'heart' ? 'heart-health' : `token-medallion token-medallion--${kind}`;
  return (
    <span
      className={`${kindClass}${hot ? ' hot' : ''}${className ? ` ${className}` : ''}`}
      aria-label={ariaLabel}
    >
      <span aria-hidden="true">
        {x}/{y}
      </span>
    </span>
  );
}
