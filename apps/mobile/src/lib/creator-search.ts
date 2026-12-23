import { CREATOR_CATEGORIES, type Dictionary, type Locale } from '@twinme/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEMO_CREATOR_IDS, fetchCreators, type CreatorQuery, type CreatorRow } from './preview-creators';

export type CreatorCategory = (typeof CREATOR_CATEGORIES)[number];
export type CreatorFilters = { categories: CreatorCategory[]; languages: Locale[] };
export const NO_FILTERS: CreatorFilters = { categories: [], languages: [] };

/** What the fan typed, without the characters that mean something else in a database search. */
export function cleanSearch(text: string): string {
  return text.normalize('NFC').replace(/[%*\\"@]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Matches name, handle, bio and category. The term must come from `cleanSearch`. */
function toQuery(t: Dictionary, term: string, filters: CreatorFilters): CreatorQuery {
  if (!term) return filters;
  const low = term.toLowerCase();
  const any = ['display_name', 'handle', 'bio'].map((f) => `${f}.ilike."%${term}%"`);
  // Categories are found by the name shown in the fan's language.
  const categories = low.length < 2 ? [] : CREATOR_CATEGORIES.filter((c) => t.identity.categories[c].toLowerCase().startsWith(low));
  if (categories.length) any.push(`category.in.(${categories.join(',')})`);
  // Sample creators are shown with a translated name and tagline that the database doesn't have.
  const samples = DEMO_CREATOR_IDS.filter((_, i) => {
    const c = t.home.creators[i];
    return c && `${c.name}\n${c.tagline}`.toLowerCase().includes(low);
  });
  if (samples.length) any.push(`creator_id.in.(${samples.join(',')})`);
  return { ...filters, any: any.join(',') };
}

type List = { query: CreatorQuery; items: CreatorRow[]; next: number | null; status: 'loading' | 'idle' | 'failed' };

/** Creators matching the search and filters, one page at a time. A new search replaces the list; late answers to an old one are dropped. */
export function useCreatorList(t: Dictionary, term: string, filters: CreatorFilters) {
  const query = useMemo(() => toQuery(t, term, filters), [t, term, filters]);
  const [state, setState] = useState<List>({ query, items: [], next: 0, status: 'loading' });
  const running = useRef<object | null>(null);
  // Until the first page of a new search is here, the old results are not shown.
  const list: List = state.query === query ? state : { query, items: [], next: 0, status: 'loading' };

  const load = useCallback(
    (from: number) => {
      const run = {};
      running.current = run;
      const finish = (change: (prev: List) => List) => {
        if (running.current !== run) return;
        running.current = null;
        setState((s) => change(s.query === query ? s : { query, items: [], next: 0, status: 'loading' }));
      };
      fetchCreators(from, query).then(
        (page) =>
          finish((prev) => ({
            query,
            // A creator who went live meanwhile shifts the pages: never show anyone twice.
            items: [...prev.items, ...page.items.filter((r) => !prev.items.some((x) => x.creator_id === r.creator_id))],
            next: page.next,
            status: 'idle',
          })),
        () => finish((prev) => ({ ...prev, status: 'failed' })),
      );
    },
    [query],
  );

  useEffect(() => load(0), [load]);

  function loadMore() {
    if (running.current || list.next === null) return;
    setState({ ...list, status: 'loading' });
    load(list.next);
  }

  return { items: list.items, next: list.next, status: list.status, loadMore };
}
