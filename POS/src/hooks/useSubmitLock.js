import { useCallback, useRef } from "react";

// Wraps an async handler so a second call is ignored while the first is still
// running. A ref (not state) is used because state updates are async: two fast
// clicks would both see the old "not busy" value and submit twice.
export default function useSubmitLock(fn) {
  const running = useRef(false);
  const latest = useRef(fn);
  latest.current = fn;

  return useCallback(async (...args) => {
    if (running.current) return;
    running.current = true;
    try {
      return await latest.current(...args);
    } finally {
      running.current = false;
    }
  }, []);
}
