import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface Toast {
  id: number;
  text: string;
  icon: string;
  tone: 'info' | 'error';
}
const Ctx = createContext<(text: string, icon?: string, tone?: Toast['tone']) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, icon = '⚡', tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, icon, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  const value = useMemo(() => push, [push]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div aria-live="polite" className="fixed right-5 bottom-24 z-[100] grid gap-2.5 md:bottom-5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex animate-rise items-center gap-2.5 rounded-2xl border bg-panel-solid px-4 py-3 text-sm font-semibold shadow-2xl ${t.tone === 'error' ? 'border-ball/50' : 'border-line-2'}`}
          >
            <span aria-hidden>{t.icon}</span>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(Ctx);
