/**
 * External Stellar wallet signing (docs/DECISIONS.md): Freighter on the web
 * build and SEP-7 `web+stellar:tx` URIs for mobile wallets.
 *
 * No secret key is ever created or stored for wallet members; only the public
 * address and wallet kind are saved so the app remembers the connection.
 */
import { StrKey, TransactionBuilder } from "@stellar/stellar-sdk";
import { KeyUnavailableError, type MemberSigner } from "@/lib/keys";
import type { TextStore } from "@/lib/saved-circles";

const WALLET_KEY = "kolocred.wallet.v1";

export type WalletKind = "freighter" | "sep7";

export interface SavedWallet {
  kind: WalletKind;
  address: string;
}

/** Minimal typed surface of the Freighter browser extension API (`window.freighterApi`). */
export interface FreighterApi {
  isConnected?: () => Promise<boolean | { isConnected: boolean }>;
  requestAccess?: () => Promise<string | { address: string; error?: string }>;
  getAddress?: () => Promise<string | { address: string; error?: string }>;
  signTransaction: (
    xdr: string,
    opts?: { networkPassphrase?: string; address?: string },
  ) => Promise<string | { signedTxXdr: string; signerAddress?: string; error?: string }>;
  signMessage?: (
    message: string,
    opts?: { address?: string },
  ) => Promise<string | { signedMessage: string; signerAddress?: string; error?: string }>;
}

/** Returns the injected Freighter API when running in a browser with Freighter installed. */
export function getFreighterApi(root: unknown = globalThis): FreighterApi | null {
  if (typeof root !== "object" || root === null) return null;
  const candidate = (root as { freighterApi?: unknown }).freighterApi;
  if (typeof candidate !== "object" || candidate === null) return null;
  if (typeof (candidate as { signTransaction?: unknown }).signTransaction !== "function") return null;
  return candidate as FreighterApi;
}

/** Builds a SEP-7 `web+stellar:tx` signing URI for an unsigned transaction XDR. */
export function buildSep7TxUri(
  xdr: string,
  opts?: { networkPassphrase?: string; callback?: string; msg?: string },
): string {
  const trimmed = xdr.trim();
  if (!trimmed) throw new Error("Transaction XDR is required");
  const params = new URLSearchParams();
  params.set("xdr", trimmed);
  if (opts?.networkPassphrase) params.set("network_passphrase", opts.networkPassphrase);
  if (opts?.callback) params.set("callback", opts.callback);
  if (opts?.msg) params.set("msg", opts.msg);
  return `web+stellar:tx?${params.toString()}`;
}

/**
 * Extracts and verifies a signed transaction XDR returned by a SEP-7 wallet,
 * accepting either a raw base64 XDR string or a callback URL containing `?xdr=…`.
 */
export function parseSep7SignedXdr(input: string, networkPassphrase: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new KeyUnavailableError("No signed transaction was returned by the wallet");
  let candidate = trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.includes("?xdr=")) {
    try {
      const url = new URL(trimmed.startsWith("?") ? `https://kolocred.local/${trimmed}` : trimmed);
      const param = url.searchParams.get("xdr");
      if (param) candidate = param.trim();
    } catch {
      // Fall through and validate as raw XDR below.
    }
  }
  try {
    const tx = TransactionBuilder.fromXDR(candidate, networkPassphrase);
    return tx.toXDR();
  } catch {
    throw new KeyUnavailableError("The signed transaction from the wallet is not valid for this network");
  }
}

/** Reads the member's public address from Freighter, requesting access if needed. */
export async function connectFreighterAddress(api: FreighterApi): Promise<string> {
  const raw = api.requestAccess ? await api.requestAccess() : api.getAddress ? await api.getAddress() : null;
  if (!raw) throw new KeyUnavailableError("Freighter did not return a Stellar address");
  if (typeof raw === "string") {
    if (!StrKey.isValidEd25519PublicKey(raw)) throw new KeyUnavailableError("Freighter returned an invalid Stellar address");
    return raw;
  }
  if (raw.error) throw new KeyUnavailableError(raw.error);
  if (!StrKey.isValidEd25519PublicKey(raw.address)) throw new KeyUnavailableError("Freighter returned an invalid Stellar address");
  return raw.address;
}

/** A `MemberSigner` backed by the Freighter browser extension. Never holds a secret key. */
export function createFreighterSigner(address: string, passphrase: string, api: FreighterApi): MemberSigner {
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new Error("Wallet address must be a valid Stellar public key");
  }
  return {
    address,
    kind: "wallet",
    canSignMessage: typeof api.signMessage === "function",
    async signTransaction(xdr, opts) {
      let result: string | { signedTxXdr: string; signerAddress?: string; error?: string };
      try {
        result = await api.signTransaction(xdr, {
          networkPassphrase: opts?.networkPassphrase ?? passphrase,
          address: opts?.address ?? address,
        });
      } catch (error) {
        throw new KeyUnavailableError(error instanceof Error ? error.message : String(error));
      }
      if (typeof result === "string") {
        if (!result.trim()) throw new KeyUnavailableError("Signing was cancelled in Freighter");
        return { signedTxXdr: result, signerAddress: address };
      }
      if (result.error || !result.signedTxXdr) {
        throw new KeyUnavailableError(result.error ?? "Signing was cancelled in Freighter");
      }
      return { signedTxXdr: result.signedTxXdr, signerAddress: result.signerAddress ?? address };
    },
    async signMessage(message) {
      if (typeof api.signMessage !== "function") {
        throw new KeyUnavailableError("This wallet does not support SEP-53 message signing");
      }
      let result: string | { signedMessage: string; signerAddress?: string; error?: string };
      try {
        result = await api.signMessage(message, { address });
      } catch (error) {
        throw new KeyUnavailableError(error instanceof Error ? error.message : String(error));
      }
      if (typeof result === "string") {
        if (!result.trim()) throw new KeyUnavailableError("Message signing was cancelled in Freighter");
        return result;
      }
      if (result.error || !result.signedMessage) {
        throw new KeyUnavailableError(result.error ?? "Message signing was cancelled in Freighter");
      }
      return result.signedMessage;
    },
  };
}

/**
 * A `MemberSigner` backed by SEP-7 `web+stellar:tx` links.
 * Opens the signing URI in the member's wallet and waits for the signed XDR
 * (either via callback or pasted back by the member).
 */
export function createSep7Signer(
  address: string,
  passphrase: string,
  openUri: (uri: string) => Promise<void>,
  waitForSignedXdr: (uri: string) => Promise<string>,
  opts?: { callback?: string; msg?: string },
): MemberSigner {
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new Error("Wallet address must be a valid Stellar public key");
  }
  return {
    address,
    kind: "wallet",
    canSignMessage: false,
    async signTransaction(xdr, signOpts) {
      const targetPassphrase = signOpts?.networkPassphrase ?? passphrase;
      const uri = buildSep7TxUri(xdr, {
        networkPassphrase: targetPassphrase,
        callback: opts?.callback,
        msg: opts?.msg,
      });
      await openUri(uri);
      const rawSigned = await waitForSignedXdr(uri);
      const signedTxXdr = parseSep7SignedXdr(rawSigned, targetPassphrase);
      return { signedTxXdr, signerAddress: address };
    },
    async signMessage() {
      throw new KeyUnavailableError("SEP-7 wallets do not support SEP-53 message signing for lender consents");
    },
  };
}

/** Persists only the public wallet address and kind (never any secret key). */
export async function saveWallet(store: TextStore, wallet: SavedWallet): Promise<SavedWallet> {
  if (!StrKey.isValidEd25519PublicKey(wallet.address)) {
    throw new Error("Wallet address must be a valid Stellar public key");
  }
  await store.setItem(WALLET_KEY, JSON.stringify(wallet));
  return wallet;
}

export async function loadWallet(store: TextStore): Promise<SavedWallet | null> {
  const raw = await store.getItem(WALLET_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedWallet>;
    if ((parsed.kind === "freighter" || parsed.kind === "sep7") && typeof parsed.address === "string" && StrKey.isValidEd25519PublicKey(parsed.address)) {
      return { kind: parsed.kind, address: parsed.address };
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearWallet(store: TextStore): Promise<void> {
  await store.setItem(WALLET_KEY, "");
}
