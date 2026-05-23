import { useCallback, useState } from 'react';

export type InspectorKind = 'portrait' | 'location' | 'villain' | 'dark-arts';

export type InspectorState = {
  image: string;
  alt: string;
  kind: InspectorKind;
};

export function useCardInspector() {
  const [inspector, setInspector] = useState<InspectorState | null>(null);

  const inspect = useCallback((image: string, alt: string, kind: InspectorKind) => {
    setInspector({ image, alt, kind });
  }, []);

  const close = useCallback(() => setInspector(null), []);

  return { inspector, inspect, close };
}
