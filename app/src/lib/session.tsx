import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { api, type Place } from './api';

/** Swap the "Current location" placeholder for a real place name, so the other person sees where. */
export async function named(a: ReturnType<typeof api>, p: Place): Promise<Place> {
  if (p.label !== 'Current location') return p;
  const r = await a.reverse(p).catch(() => null);
  return { ...p, label: r?.name ?? 'Pickup point' };
}

type Me = { id: string; name: string; gender: 'female' | 'male' | 'other' };
export type Mode = 'ride' | 'drive';
/** The trip being planned: where from, where to, and whether you're riding or driving. */
export type Plan = { mode: Mode; from: Place | null; to: Place | null };

type Session = {
  me: Me | null;
  setMe: (m: Me | null) => void;
  api: ReturnType<typeof api>;
  plan: Plan;
  setPlan: (p: Plan) => void;
};

const Ctx = createContext<Session | null>(null);

/** Holds the signed-in user and the trip being planned. Dev-only: kept in memory, gone when the app restarts. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [plan, setPlan] = useState<Plan>({ mode: 'ride', from: null, to: null });
  const value = useMemo(() => ({ me, setMe, api: api(me?.id ?? null), plan, setPlan }), [me, plan]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
