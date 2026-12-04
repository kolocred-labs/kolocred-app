import { useCallback, useEffect, useState } from "react";
import { useMember } from "@/components/MemberSession";
import { usePoll } from "@/components/usePoll";
import type { CircleState, Outcome } from "@/lib/circle";
import { NotACircleError, readCircle, readPaid } from "@/lib/stellar";
import messages from "@/messages/en.json";

export interface LoadedCircle {
  circle: CircleState;
  paid: Map<string, Outcome>;
}

/**
 * One circle's state and contribution card, re-read every 10 seconds while
 * the app is in the foreground. Keeps the last loaded state when a refresh
 * fails, and says so.
 */
export function useCircle(address: string, withCard = true) {
  const { config } = useMember();
  const [loaded, setLoaded] = useState<LoadedCircle | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const circle = await readCircle(config, address);
      const paid = withCard ? await readPaid(config, circle) : new Map<string, Outcome>();
      setLoaded({ circle, paid });
      setError(null);
    } catch (failure) {
      setError(failure instanceof NotACircleError ? failure.message : messages.home.loadFailed);
    }
  }, [config, address, withCard]);

  useEffect(() => {
    // Reading the network is a call to an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  usePoll(load, true);

  return { loaded, error, reload: load };
}
