/**
 * Screen-to-screen navigation: a small stack, with Android's back button
 * going back one screen (docs/DECISIONS.md, "Own navigation, no router").
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { BackHandler } from "react-native";

export type Route =
  | { name: "welcome" }
  | { name: "setup" }
  | { name: "home" }
  | { name: "create" }
  | { name: "circle"; address: string }
  | { name: "join"; address: string }
  | { name: "contribute"; address: string }
  | { name: "record" }
  | { name: "consents" }
  | { name: "log" }
  | { name: "backup" };

interface NavigationContext {
  route: Route;
  /** Opens `route` on top of the current screen. */
  go: (route: Route) => void;
  /** Returns to the previous screen; does nothing on the first one. */
  back: () => void;
  /** Replaces the whole stack, e.g. after creating an account. */
  reset: (...routes: Route[]) => void;
  /** Replaces the current screen, e.g. Join with the circle once joined. */
  replace: (route: Route) => void;
}

const Context = createContext<NavigationContext | null>(null);

export function NavigationProvider({ initial, children }: { initial: Route[]; children: React.ReactNode }) {
  const [stack, setStack] = useState<Route[]>(initial);
  const go = useCallback((route: Route) => setStack((current) => [...current, route]), []);
  const back = useCallback(() => setStack((current) => (current.length > 1 ? current.slice(0, -1) : current)), []);
  const reset = useCallback((...routes: Route[]) => setStack(routes), []);
  const replace = useCallback((route: Route) => setStack((current) => [...current.slice(0, -1), route]), []);

  const depth = stack.length;
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (depth <= 1) return false;
      back();
      return true;
    });
    return () => subscription.remove();
  }, [depth, back]);

  const value = useMemo(
    () => ({ route: stack[stack.length - 1] ?? ({ name: "welcome" } as const), go, back, reset, replace }),
    [stack, go, back, reset, replace],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useNavigation(): NavigationContext {
  const context = useContext(Context);
  if (!context) throw new Error("useNavigation must be used inside NavigationProvider");
  return context;
}
