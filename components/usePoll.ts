import { useEffect, useRef } from "react";
import { AppState } from "react-native";

/** How often waiting claims are re-read (docs/SCREENS.md). */
export const POLL_INTERVAL_MS = 10_000;

/**
 * Calls `poll` every `POLL_INTERVAL_MS` while `active` and while the app is
 * in the foreground, so a phone in a pocket does not keep using data.
 */
export function usePoll(poll: () => void | Promise<void>, active: boolean): void {
  const latest = useRef(poll);
  useEffect(() => {
    latest.current = poll;
  }, [poll]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void latest.current();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [active]);
}
