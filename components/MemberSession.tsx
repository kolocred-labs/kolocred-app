/**
 * The member on this phone: their key (lib/keys.ts in the phone's secure
 * storage), the circles saved on the phone, and the credit API client.
 * Screens read it with `useMember` or, once set up, `useReadyMember`.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CreditApi, readCreditApiUrl } from "@/lib/credit-api";
import { createMemberKey, loadMemberSigner, type MemberSigner } from "@/lib/keys";
import { platformKeyStore } from "@/lib/keystore";
import { forgetCircle, listCircles, saveCircle, type SavedCircle, type TextStore } from "@/lib/saved-circles";
import { appConfig, fundTestnetAccount, nowSecs, readCircle, type NetworkConfig } from "@/lib/stellar";
import { createLocalReminderBackend, loadReminderPreference, saveReminderPreference, syncReminders, type CircleReminderInput, type ReminderPreference } from "@/lib/reminders";
import messages from "@/messages/en.json";

export type Session =
  | { status: "loading" }
  | { status: "unconfigured" }
  | { status: "no-account" }
  | { status: "ready"; signer: MemberSigner };

interface SessionContext {
  config: NetworkConfig;
  session: Session;
  /** Makes the key, funds the testnet account and signs the member in. */
  createAccount: () => Promise<void>;
  circles: SavedCircle[];
  rememberCircle: (address: string, name: string) => Promise<void>;
  forget: (address: string) => Promise<void>;
  /** `null` when this build has no credit API configured. */
  creditApi: CreditApi | null;
  reminderPref: ReminderPreference;
  setReminderPreference: (pref: ReminderPreference) => Promise<void>;
  rescheduleReminders: () => Promise<void>;
}

const Context = createContext<SessionContext | null>(null);
const circleStore: TextStore = AsyncStorage;

export function MemberSessionProvider({ children }: { children: React.ReactNode }) {
  const config = useMemo(() => appConfig(), []);
  const apiUrl = useMemo(() => readCreditApiUrl(process.env.EXPO_PUBLIC_CREDIT_API_URL), []);
  const store = useMemo(() => platformKeyStore(), []);
  const [session, setSession] = useState<Session>(config.contracts ? { status: "loading" } : { status: "unconfigured" });
  const [circles, setCircles] = useState<SavedCircle[]>([]);
  const [reminderPref, setReminderPrefState] = useState<ReminderPreference>("unset");
  const reminderBackend = useMemo(
    () =>
      createLocalReminderBackend((item) => ({
        title: item.kind === "day_before" ? messages.reminders.dayBeforeTitle : messages.reminders.hourBeforeTitle,
        body: (item.kind === "day_before" ? messages.reminders.dayBeforeBody : messages.reminders.hourBeforeBody)
          .replace("{round}", String(item.round))
          .replace("{circle}", item.circleName),
      })),
    [],
  );

  useEffect(() => {
    if (!config.contracts) return;
    let current = true;
    loadMemberSigner(store, config.passphrase)
      .then((signer): Session => (signer ? { status: "ready", signer } : { status: "no-account" }))
      .catch((): Session => ({ status: "no-account" }))
      .then((next) => {
        if (current) setSession(next);
      });
    listCircles(circleStore)
      .then((list) => {
        if (current) setCircles(list);
      })
      .catch(() => undefined);
    loadReminderPreference(circleStore)
      .then((pref) => {
        if (current) setReminderPrefState(pref);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [config, store]);

  const createAccount = useCallback(async () => {
    const existing = await loadMemberSigner(store, config.passphrase);
    const address = existing?.address ?? (await createMemberKey(store));
    // Funding is safe to repeat: a key saved before a failed funding is funded on retry.
    await fundTestnetAccount(config, address);
    const signer = await loadMemberSigner(store, config.passphrase);
    if (!signer) throw new Error("The new key was not saved");
    setSession({ status: "ready", signer });
  }, [config, store]);

  const rememberCircle = useCallback(async (address: string, name: string) => {
    setCircles(await saveCircle(circleStore, address, name));
  }, []);

  const forget = useCallback(async (address: string) => {
    setCircles(await forgetCircle(circleStore, address));
  }, []);

  const signer = session.status === "ready" ? session.signer : null;
  const creditApi = useMemo(() => (apiUrl && signer ? new CreditApi(apiUrl, signer, config.passphrase) : null), [apiUrl, signer, config]);

  const rescheduleReminders = useCallback(async () => {
    if (!signer) return;
    if (reminderPref !== "enabled") {
      await syncReminders(reminderBackend, reminderPref, [], signer.address, nowSecs());
      return;
    }
    const inputs: CircleReminderInput[] = [];
    for (const saved of circles) {
      try {
        const circle = await readCircle(config, saved.address);
        inputs.push({ circle, name: saved.name || saved.address.slice(0, 6) });
      } catch {
        // Unreachable circles are skipped and retried on the next reschedule.
      }
    }
    await syncReminders(reminderBackend, reminderPref, inputs, signer.address, nowSecs());
  }, [signer, reminderPref, reminderBackend, circles, config]);

  const setReminderPreference = useCallback(async (pref: ReminderPreference) => {
    const saved = await saveReminderPreference(circleStore, pref);
    setReminderPrefState(saved);
  }, []);

  useEffect(() => {
    if (signer && reminderPref === "enabled") {
      void rescheduleReminders();
    }
  }, [signer, reminderPref, circles, rescheduleReminders]);

  const value = useMemo(
    () => ({
      config,
      session,
      createAccount,
      circles,
      rememberCircle,
      forget,
      creditApi,
      reminderPref,
      setReminderPreference,
      rescheduleReminders,
    }),
    [config, session, createAccount, circles, rememberCircle, forget, creditApi, reminderPref, setReminderPreference, rescheduleReminders],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useMember(): SessionContext {
  const context = useContext(Context);
  if (!context) throw new Error("useMember must be used inside MemberSessionProvider");
  return context;
}

/** The set-up member; only for screens shown after Set up. */
export function useReadyMember(): SessionContext & { signer: MemberSigner } {
  const context = useMember();
  if (context.session.status !== "ready") throw new Error("No member on this phone yet");
  return { ...context, signer: context.session.signer };
}
