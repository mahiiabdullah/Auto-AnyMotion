// Server-sent events: the window listens for job progress and project changes.
type Listener = (event: string, data: unknown) => void;

const listeners = new Set<Listener>();

export const subscribe = (listener: Listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const emit = (event: string, data: unknown) => {
  for (const listener of listeners) {
    try {
      listener(event, data);
    } catch {
      // a closed connection; it unsubscribes itself
    }
  }
};
