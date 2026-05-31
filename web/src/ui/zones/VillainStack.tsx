import type { HogwartsGameState, VillainState } from '../../engine/types';
import { canHeroAct } from '../gameSelectors';
import { CardFrame, getVillainImage } from '../components/CardFrame';
import { GhostSlot } from '../components/GhostSlot';
import type { InspectorKind } from '../hooks/useCardInspector';

function villainHpAria(v: VillainState, assigned: number): string {
  const base = `${v.currentHp} of ${v.maxHp} health`;
  if (assigned <= 0) return base;
  const pending = Math.max(0, v.currentHp - assigned);
  return `${base}, pending ${pending} after assigned attacks`;
}

interface VillainStackProps {
  G: HogwartsGameState;
  playerId: string;
  isMyTurn: boolean;
  onFocus: (index: number) => void;
  onAssign: (index: number, delta: number) => void;
  onAttack: (index: number) => void;
  onInspect: (image: string, alt: string, kind: InspectorKind) => void;
  gateAction: (allowed: boolean, reason?: string) => boolean;
}

const VILLAIN_SLOTS = 4;

export function VillainStack({
  G,
  playerId,
  isMyTurn,
  onFocus,
  onAssign,
  onAttack,
  onInspect,
  gateAction,
}: VillainStackProps) {
  return (
    <div className="villains-section">
      <div className="villain-row">
        {Array.from({ length: VILLAIN_SLOTS }, (_, i) => {
          const v = G.activeVillains[i];
          if (!v || (!v.isActive && v.currentHp <= 0)) {
            return <GhostSlot key={`vghost-${i}`} kind="villain" className="villain-ghost" />;
          }

          const assigned = G.attackAssignments[String(i)] ?? 0;
          const pendingHp = assigned > 0 ? Math.max(0, v.currentHp - assigned) : null;
          const focused = G.focusedVillainIndex === i;
          const showAssign = focused;

          return (
            <div
              key={`${v.villainId}-${i}`}
              className={`villain-slot${focused ? ' focused' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onFocus(i);
              }}
            >
              <CardFrame
                kind="villain"
                image={getVillainImage(v.villainId)}
                alt={v.villainId}
                onDoubleClick={() =>
                  onInspect(getVillainImage(v.villainId), v.villainId, 'villain')
                }
              >
                <div className="villain-overlay">
                  <div className="villain-hp" aria-label={villainHpAria(v, assigned)}>
                    <span className="villain-hp__val">
                      {v.currentHp}/{v.maxHp}
                    </span>
                    {pendingHp !== null && (
                      <span className="villain-hp__preview">→ {pendingHp}</span>
                    )}
                  </div>
                  {showAssign && (
                    <div
                      className="atk-assign"
                      role="group"
                      aria-label={`${assigned} attacks assigned`}
                    >
                      <button
                        type="button"
                        disabled={!isMyTurn}
                        aria-label="Remove assigned attack"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAssign(i, -1);
                        }}
                      >
                        −
                      </button>
                      <span className={`atk-assign__val${assigned > 0 ? ' hot' : ''}`}>
                        {assigned}
                      </span>
                      <button
                        type="button"
                        disabled={!isMyTurn}
                        aria-label="Add assigned attack"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAssign(i, 1);
                        }}
                      >
                        +
                      </button>
                      {assigned > 0 && (
                        <button
                          type="button"
                          className="atk-apply"
                          disabled={!isMyTurn}
                          onClick={(e) => {
                            e.stopPropagation();
                            const gate = canHeroAct(G, playerId);
                            if (!gateAction(gate.allowed, gate.reason)) return;
                            onAttack(i);
                          }}
                        >
                          ATK
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </CardFrame>
            </div>
          );
        })}
      </div>
    </div>
  );
}
