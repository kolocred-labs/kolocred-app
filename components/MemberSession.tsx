/**
 * The member on this phone: their key (lib/keys.ts in the phone's secure
 * storage) or connected external wallet (lib/wallet.ts), the circles saved on
 * the phone, and the credit API client.
 * Screens read it with `useMember` or, once set up, `useReadyMember`.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Linking } from "react-native";
import { CreditApi, readCreditApiUrl } from "@/lib/credit-api";
import { createMemberKey, KeyUnavailableError, loadMemberSigner, type MemberSigner } from "@/lib/keys";
import { platformKeyStore } from "@/lib/keystore";
import { forgetCircle, listCircles, saveCircle, type SavedCircle, type TextStore } from "@/lib/saved-circles";
import { appConfig, fundTestnetAccount, type NetworkConfig } from "@/lib/stellar";
import {
  connectFreighterAddress,
  createFreighterSigner,
  createSep7Signer,
  getFreighterApi,
  loadWallet,
  saveWallet,
} from "@/lib/wallet";

export type Session =
  | { status: "loading" }
  | { status: "unconfigured" }
  | { status: "no-account" }
  | { status: "ready"; signer: MemberSigner };

export interface PendingSep7Sign {
  uri: string;
  submit: (signedXdrOrCallback: string) => void;
  cancel: () => void;
}

interface SessionContext {
  config: NetworkConfig;
  session: Session;
  /** Makes the key, funds the testnet account and signs the member in. */
  createAccount: () => Promise<void>;
  /** Connects the Freighter browser wallet without creating or storing a secret key. */
  connectFreighter: () => Promise<void>;
  /** Connects an external mobile/desktop wallet by public address using SEP-7 links. */
  connectSep7Wallet: (address: string) => Promise<void>;
  /** Active SEP-7 signing request awaiting a signed XDR paste or callback, if any. */
  pendingSep7: PendingSep7Sign | null;
  circles: SavedCircle[];
  rememberCircle: (address: string, name: string) => Promise<void>;
  forget: (address: string) => Promise<void>;
  /** `null` when this build has no credit API configured. */
  creditApi: CreditApi | null;
}

const Context = createContext<SessionContext | null>(null);
const appStore: TextStore = AsyncStorage;

export function MemberSessionProvider({ children }: { children: React.ReactNode }) {
  const config = useMemo(() => appConfig(), []);
  const apiUrl = useMemo(() => readCreditApiUrl(process.env.EXPO_PUBLIC_CREDIT_API_URL), []);
  const store = useMemo(() => platformKeyStore(), []);
  const [session, setSession] = useState<Session>(config.contracts ? { status: "loading" } : { status: "unconfigured" });
  const [circles, setCircles] = useState<SavedCircle[]>([]);
  const [pendingSep7, setPendingSep7] = useState<PendingSep7Sign | null>(null);
  const sep7Resolver = useRef<{ resolve: (xdr: string) => void; reject: (err: Error) => void } | null>(null);

  const buildSep7Signer = useCallback(
    (address: string): MemberSigner =>
      createSep7Signer(
        address,
        config.passphrase,
        async (uri) => {
          await Linking.openURL(uri).catch(() => undefined);
        },
        (uri) =>
          new Promise<string>((resolve, reject) => {
            sep7Resolver.current = { resolve, reject };
            setPendingSep7({
              uri,
              submit(value) {
                const pending = sep7Resolver.current;
                sep7Resolver.current = null;
                setPendingSep7(null);
                pending?.resolve(value);
              },
              cancel() {
                const pending = sep7Resolver.current;
                sep7Resolver.current = null;
                setPendingSep7(null);
                pending?.reject(new KeyUnavailableError("Signing was cancelled"));
              },
            });
          }),
        { msg: "KoloCred transaction" },
      ),
    [config.passphrase],
  );

  useEffect(() => {
    if (!config.contracts) return;
    let current = true;
    const init = async (): Promise<Session> => {
      const localSigner = await loadMemberSigner(store, config.passphrase).catch(() => null);
      if (localSigner) return { status: "ready", signer: localSigner };
      const savedWallet = await loadWallet(appStore).catch(() => null);
      if (savedWallet) {
        if (savedWallet.kind === "freighter") {
          const api = getFreighterApi();
          if (api) return { status: "ready", signer: createFreighterSigner(savedWallet.address, config.passphrase, api) };
        }
        return { status: "ready", signer: buildSep7Signer(savedWallet.address) };
      }
      return { status: "no-account" };
    };
    init()
      .then((next) => {
        if (current) setSession(next);
      })
      .catch(() => {
        if (current) setSession({ status: "no-account" });
      });
    listCircles(appStore)
      .then((list) => {
        if (current) setCircles(list);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [config, store, buildSep7Signer]);

  const createAccount = useCallback(async () => {
    const existing = await loadMemberSigner(store, config.passphrase);
    const address = existing?.address ?? (await createMemberKey(store));
    // Funding is safe to repeat: a key saved before a failed funding is funded on retry.
    await fundTestnetAccount(config, address);
    const signer = await loadMemberSigner(store, config.passphrase);
    if (!signer) throw new Error("The new key was not saved");
    setSession({ status: "ready", signer });
  }, [config, store]);

  const connectFreighter = useCallback(async () => {
    const api = getFreighterApi();
    if (!api) throw new KeyUnavailableError("Freighter wallet extension was not found");
    const address = await connectFreighterAddress(api);
    await saveWallet(appStore, { kind: "freighter", address });
    setSession({ status: "ready", signer: createFreighterSigner(address, config.passphrase, api) });
  }, [config.passphrase]);

  const connectSep7Wallet = useCallback(
    async (address: string) => {
      const trimmed = address.trim();
      await saveWallet(appStore, { kind: "sep7", address: trimmed });
      setSession({ status: "ready", signer: buildSep7Signer(trimmed) });
    },
    [buildSep7Signer],
  );

  const rememberCircle = useCallback(async (address: string, name: string) => {
    setCircles(await saveCircle(appStore, address, name));
  }, []);

  const forget = useCallback(async (address: string) => {
    setCircles(await forgetCircle(appStore, address));
  }, []);

  const signer = session.status === "ready" ? session.signer : null;
  const creditApi = useMemo(() => (apiUrl && signer ? new CreditApi(apiUrl, signer, config.passphrase) : null), [apiUrl, signer, config]);

  const value = useMemo(
    () => ({
      config,
      session,
      createAccount,
      connectFreighter,
      connectSep7Wallet,
      pendingSep7,
      circles,
      rememberCircle,
      forget,
      creditApi,
    }),
    [config, session, createAccount, connectFreighter, connectSep7Wallet, pendingSep7, circles, rememberCircle, forget, creditApi],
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
