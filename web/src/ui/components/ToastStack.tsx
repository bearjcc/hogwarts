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
  const latestMessage = toasts.length > 0 ? toasts[toasts.length - 1].message : '';
  return (
    <>
      {/* Visually-hidden live region for screen readers. Always in DOM so
          aria-live picks up changes. aria-atomic ensures the entire content
          is announced on each change. */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {latestMessage}
      </div>
      {toasts.length > 0 && (
        <div className="toast-stack">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast--${t.kind ?? 'info'}`} role="status">
              {t.message}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
