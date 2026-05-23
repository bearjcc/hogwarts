import type { TurnGuidance } from '../gameSelectors';

export function TurnGuidanceStrip({ guidance }: { guidance: TurnGuidance }) {
  return (
    <div className={`turn-guidance turn-guidance--${guidance.urgency}`} role="status">
      <span className="turn-guidance__headline">{guidance.headline}</span>
      <span className="turn-guidance__detail">{guidance.detail}</span>
    </div>
  );
}
