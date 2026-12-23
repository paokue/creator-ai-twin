import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSession } from './session';
import { supabase } from './supabase';

export type MarkKind = 'like' | 'follow';
const keyOf = (kind: MarkKind, creatorId: string) => `${kind}:${creatorId}`;

const MarksContext = createContext<{
  has: (kind: MarkKind, creatorId: string) => boolean;
  /** Changes it on screen at once; throws (and changes it back) if it couldn't be saved. */
  toggle: (kind: MarkKind, creatorId: string) => Promise<void>;
  following: number;
}>({ has: () => false, toggle: async () => {}, following: 0 });

/** The signed-in fan's hearts and follows, shared by every screen so they always agree. */
export function MarksProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [state, setState] = useState<{ userId?: string; keys: ReadonlySet<string> }>({ keys: new Set() });
  const busy = useRef(new Set<string>());
  // Another account's marks are never shown, not even while the new ones load.
  const keys = useMemo<ReadonlySet<string>>(() => (userId && state.userId === userId ? state.keys : new Set()), [state, userId]);

  useEffect(() => {
    if (!userId) return;
    let on = true;
    void supabase
      .from('creator_marks')
      .select('creator_id, kind')
      .then(({ data }) => {
        if (on && data) setState({ userId, keys: new Set(data.map((m) => keyOf(m.kind as MarkKind, m.creator_id))) });
      });
    return () => {
      on = false;
    };
  }, [userId]);

  const toggle = useCallback(
    async (kind: MarkKind, creatorId: string) => {
      const key = keyOf(kind, creatorId);
      if (!userId || busy.current.has(key)) return;
      const on = !keys.has(key);
      const show = (v: boolean) =>
        setState((s) => {
          const next = new Set(s.userId === userId ? s.keys : []);
          if (v) next.add(key);
          else next.delete(key);
          return { userId, keys: next };
        });
      busy.current.add(key);
      show(on);
      try {
        const row = { fan_id: userId, creator_id: creatorId, kind };
        const { error } = on ? await supabase.from('creator_marks').insert(row) : await supabase.from('creator_marks').delete().match(row);
        if (error && error.code !== '23505') throw error; // already saved, e.g. on another phone
      } catch (e) {
        show(!on);
        throw e;
      } finally {
        busy.current.delete(key);
      }
    },
    [keys, userId],
  );

  const value = useMemo(
    () => ({
      has: (kind: MarkKind, id: string) => keys.has(keyOf(kind, id)),
      toggle,
      following: [...keys].filter((k) => k.startsWith('follow:')).length,
    }),
    [keys, toggle],
  );
  return <MarksContext.Provider value={value}>{children}</MarksContext.Provider>;
}

export const useMarks = () => useContext(MarksContext);
