import { useSyncExternalStore } from 'react';

let requests = 0;
const listeners = new Set<() => void>();

/** Asks the tour layer to start the tour again. */
export function requestTour(): void {
  requests++;
  listeners.forEach((f) => f());
}

/** Counts the restart requests, so the layer starts the tour each time the count grows. */
export function useTourRequests(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => requests,
  );
}
