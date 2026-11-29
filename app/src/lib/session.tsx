import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';

type Me = { id: string; name: string; gender: 'female' | 'male' | 'other' };

const Ctx = createContext<{ me: Me | null; setMe: (m: Me | null) => void; api: ReturnType<typeof api> } | null>(null);

/** Holds the signed-in user. Dev-only: kept in memory, gone when the app restarts. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const value = useMemo(() => ({ me, setMe, api: api(me?.id ?? null) }), [me]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
