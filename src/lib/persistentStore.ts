import { useSyncExternalStore } from "react";

type Updater<T> = T | ((current: T) => T);

export type PersistentStore<T> = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
  getServerSnapshot: () => T;
  set: (update: Updater<T>) => void;
};

/**
 * A tiny store kept in localStorage, so a visitor's work survives reloads.
 * The server (and the first client render) always see `initial`; saved data
 * replaces it straight after hydration. `parse` validates what was saved and
 * returns null to fall back to `initial`.
 */
export function createPersistentStore<T>(
  key: string,
  initial: T,
  parse: (saved: unknown) => T | null,
): PersistentStore<T> {
  let state = initial;
  let loaded = false;
  const listeners = new Set<() => void>();

  const load = () => {
    if (loaded || typeof window === "undefined") return;
    loaded = true;
    try {
      const raw = window.localStorage.getItem(key);
      const saved = raw ? parse(JSON.parse(raw)) : null;
      if (saved) state = saved;
    } catch {
      // Unreadable or unavailable storage: start from `initial`.
    }
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      load();
      return state;
    },
    getServerSnapshot() {
      return initial;
    },
    set(update) {
      load();
      state = typeof update === "function" ? (update as (current: T) => T)(state) : update;
      try {
        window.localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // Private mode or a full quota: keep working in memory for this visit.
      }
      listeners.forEach((listener) => listener());
    },
  };
}

export function usePersistentStore<T>(store: PersistentStore<T>) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

/** Short random id for list rows. Call from event handlers, never during render. */
export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

/** Runtime helpers for `parse` functions. */
export const is = {
  record: (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value),
  string: (value: unknown): value is string => typeof value === "string",
  oneOf: <T extends string>(options: readonly T[], value: unknown): value is T =>
    typeof value === "string" && (options as readonly string[]).includes(value),
};
