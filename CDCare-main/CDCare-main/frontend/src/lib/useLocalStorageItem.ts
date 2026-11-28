import { useSyncExternalStore } from 'react';

// Re-read when another tab changes localStorage.
function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

// Reads a raw localStorage string. Returns null on the server and
// during hydration so the first client render matches the server HTML.
export function useLocalStorageItem(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key),
    () => null,
  );
}

// Parses a stored JSON array. Returns null if missing or invalid.
export function parseStoredArray<T>(
  raw: string | null,
  label: string,
): T[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch (e) {
    console.error(`Error loading ${label}:`, e);
    return null;
  }
}
