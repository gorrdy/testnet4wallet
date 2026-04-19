import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

interface SwApi {
  needRefresh: boolean;
  updateServiceWorker: (reload?: boolean) => Promise<void>;
  checkForUpdate: () => Promise<'latest' | 'available'>;
}

const Ctx = createContext<SwApi | null>(null);

export function SwProvider({ children }: { children: ReactNode }) {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, r) {
      if (r) setRegistration(r);
    },
  });

  // Poll for updates; PWA standalone mode doesn't fire window focus reliably,
  // so use visibilitychange as the primary trigger with a 60s heartbeat.
  useEffect(() => {
    if (!registration) return;
    const poll = () => { void registration.update().catch(() => {}); };
    poll();
    const id = setInterval(poll, 60_000);
    const onVis = () => { if (document.visibilityState === 'visible') poll(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', poll);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', poll);
    };
  }, [registration]);

  // needRefresh may flip asynchronously after registration.update(); read it fresh
  // from a ref so checkForUpdate doesn't capture a stale value.
  const needRefreshRef = useRef(needRefresh);
  useEffect(() => { needRefreshRef.current = needRefresh; }, [needRefresh]);

  const checkForUpdate = useCallback(async (): Promise<'latest' | 'available'> => {
    if (!registration) return 'latest';
    try { await registration.update(); } catch { /* offline or network hiccup */ }
    await new Promise((r) => setTimeout(r, 800));
    return needRefreshRef.current ? 'available' : 'latest';
  }, [registration]);

  return (
    <Ctx.Provider value={{ needRefresh, updateServiceWorker, checkForUpdate }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSw(): SwApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSw outside SwProvider');
  return v;
}
