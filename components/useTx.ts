import { useCallback, useState } from "react";
import { TxFailure, type TxState } from "@/lib/stellar";
import messages from "@/messages/en.json";

/**
 * Runs one transaction at a time and keeps its state and error for
 * `TxLine`. `run` resolves to the result, or `undefined` when it failed.
 */
export function useTx() {
  const [state, setState] = useState<TxState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = state !== null && state !== "confirmed" && error === null;

  const run = useCallback(async <T,>(send: (onState: (state: TxState) => void) => Promise<T>): Promise<T | undefined> => {
    setError(null);
    setState("preparing");
    try {
      return await send(setState);
    } catch (failure) {
      setError(failure instanceof TxFailure ? failure.message : messages.tx.failed);
      return undefined;
    }
  }, []);

  const clear = useCallback(() => {
    setState(null);
    setError(null);
  }, []);

  return { state, error, busy, run, clear };
}
