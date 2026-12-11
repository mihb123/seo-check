import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") window.addEventListener("popstate", notify);

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const snapshot = () => window.location.pathname + window.location.search;

export function navigate(to: string, { replace = false } = {}) {
  if (to === snapshot()) return;
  if (replace) window.history.replaceState(null, "", to);
  else window.history.pushState(null, "", to);
  notify();
  if (!replace) window.scrollTo({ top: 0 });
}

export function useLocation() {
  const loc = useSyncExternalStore(subscribe, snapshot);
  const url = new URL(loc, window.location.origin);
  return { pathname: url.pathname, params: url.searchParams };
}

export function useQueryState(key: string, fallback: string): [string, (v: string) => void] {
  const { params } = useLocation();
  const value = params.get(key) ?? fallback;
  const set = useCallback(
    (v: string) => {
      const next = new URL(window.location.href);
      if (v === fallback || v === "") next.searchParams.delete(key);
      else next.searchParams.set(key, v);
      navigate(next.pathname + next.search, { replace: true });
    },
    [key, fallback],
  );
  return [value, set];
}
