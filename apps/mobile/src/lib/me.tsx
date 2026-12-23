import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSession } from './session';
import { supabase } from './supabase';

export type Me = { id: string; display_name: string; avatar_url: string | null; timezone: string; date_of_birth: string | null; role: string };
const MeContext = createContext<{ me: Me | null; refresh: () => Promise<void> }>({ me: null, refresh: async () => {} });

/** The signed-in person's own profile row, shared so every screen shows the same name and photo. */
export function MeProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [me, setMe] = useState<Me | null>(null);
  const fetchMe = useCallback(
    () => (userId ? supabase.from('profiles').select('id, display_name, avatar_url, timezone, date_of_birth, role').eq('id', userId).maybeSingle() : null),
    [userId],
  );
  const refresh = useCallback(async () => {
    const r = await fetchMe();
    if (r?.data) setMe(r.data as Me);
  }, [fetchMe]);
  useEffect(() => {
    let on = true;
    void fetchMe()?.then((r) => on && r.data && setMe(r.data as Me));
    return () => {
      on = false;
    };
  }, [fetchMe]);
  const value = useMemo(() => ({ me: me && me.id === userId ? me : null, refresh }), [me, userId, refresh]);
  return <MeContext value={value}>{children}</MeContext>;
}

export const useMe = () => use(MeContext);
