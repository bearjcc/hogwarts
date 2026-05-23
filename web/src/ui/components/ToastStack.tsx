import { useCallback, useEffect, useState } from 'react';

export interface Toast {
  id: string;
  message: string;
  kind?: 'info' | 'warn' | 'error';
}

export function useToasts(durationMs = 3200) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((message: string, kind: Toast['kind'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, kind }]);
    return id;
  }, []);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.slice(1));
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [toasts, durationMs]);

  return { toasts, push };
}

export function ToastStack({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.kind ?? 'info'}`} role="status">
          {t.message}
        </div>
      ))}
    </div>
  );
}
