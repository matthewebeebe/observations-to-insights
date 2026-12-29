'use client';

import { useCallback, useRef, useState } from 'react';
import type { StrategyApproach } from './types';

export interface Suggestion {
  id: string;
  content: string;
  approach?: StrategyApproach;
  selected: boolean;
}

export interface SuggestionList {
  items?: Suggestion[];
  loading?: boolean;
  failed?: boolean;
}

// Suggestions shown at a time in a panel
export const VISIBLE_SUGGESTIONS = 3;

type Fetch = (exclude: string[]) => Promise<Pick<Suggestion, 'content' | 'approach'>[]>;

// AI suggestions for one column, keyed by the item they build on
export function useSuggestions() {
  const [lists, setLists] = useState<Record<string, SuggestionList>>({});
  // Mirrors `lists` so that quick clicks and late answers never act on old state
  const latest = useRef(lists);
  // Goes up whenever a list is thrown away, so answers to old requests are ignored
  const version = useRef<Record<string, number>>({});

  const update = useCallback((key: string, list: SuggestionList) => {
    latest.current = { ...latest.current, [key]: list };
    setLists(latest.current);
  }, []);

  const request = useCallback(async (key: string, fetch: Fetch) => {
    const before = latest.current[key];
    if (before?.loading) return;
    const started = version.current[key] ?? 0;
    update(key, { ...before, loading: true, failed: false });
    try {
      const fresh = await fetch((before?.items ?? []).map(s => s.content));
      if ((version.current[key] ?? 0) !== started) return;
      const items = latest.current[key]?.items ?? [];
      const unselected = items.filter(s => !s.selected);
      update(key, {
        items: [
          ...items.filter(s => s.selected),
          // Drop the ones already on screen, so new ones take their place
          ...unselected.slice(VISIBLE_SUGGESTIONS),
          ...fresh.map(s => ({ ...s, id: crypto.randomUUID(), selected: false })),
        ],
      });
    } catch (error) {
      if ((version.current[key] ?? 0) !== started) return;
      console.error('Error fetching suggestions:', error);
      update(key, { ...latest.current[key], loading: false, failed: true });
    }
  }, [update]);

  // Fetches the first suggestions, unless there already are some
  const load = useCallback((key: string, fetch: Fetch) => {
    if (!latest.current[key]?.items) return request(key, fetch);
  }, [request]);

  const setSelected = useCallback((key: string, id: string, selected: boolean) => {
    const list = latest.current[key];
    if (!list?.items) return;
    update(key, { ...list, items: list.items.map(s => (s.id === id ? { ...s, selected } : s)) });
  }, [update]);

  // Throws away suggestions that no longer match what they were based on
  const invalidate = useCallback((key: string) => {
    version.current[key] = (version.current[key] ?? 0) + 1;
    if (latest.current[key]) update(key, {});
  }, [update]);

  const invalidateAll = useCallback(() => {
    Object.keys(latest.current).forEach(invalidate);
  }, [invalidate]);

  return { lists, load, more: request, setSelected, invalidate, invalidateAll };
}
