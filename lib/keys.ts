/**
 * The member's Stellar key (docs/DECISIONS.md, "The member's key lives on
 * the phone, behind its lock"). The secret is written once, read only to
 * sign, and never shown or sent anywhere. Storage is injected so this module
 * stays testable; lib/keystore.ts provides the phone's secure storage.
 */
import { Keypair, TransactionBuilder, hash } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";

/** Where the key is kept. `readSecret` may ask for the phone's fingerprint, face or PIN. */
export interface KeyStore {
  readAddress(): Promise<string | null>;
  readSecret(): Promise<string | null>;
  save(address: string, secret: string): Promise<void>;
  clear(): Promise<void>;
}

/** What screens need to sign the member's transactions and consents. */
export interface MemberSigner {
  address: string;
  /** Whether the signer is a local key on this phone or an external wallet. */
  kind?: "local" | "wallet";
  /** Whether this signer can produce SEP-53 message signatures (false for wallets without SEP-53). */
  canSignMessage?: boolean;
  signTransaction: (xdr: string, opts?: { networkPassphrase?: string; address?: string }) => Promise<{ signedTxXdr: string; signerAddress?: string }>;
  /** A SEP-53 signature over `message`, base64. */
  signMessage: (message: string) => Promise<string>;
}

/** Raised when the key cannot be read: the phone check was cancelled, or the key is gone. */
export class KeyUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyUnavailableError";
  }
}

/** Makes a new key and stores it. Refuses to replace a key that already exists. */
export async function createMemberKey(store: KeyStore, random: () => Keypair = () => Keypair.random()): Promise<string> {
  if (await store.readAddress()) throw new Error("This phone already has a KoloCred account");
  const keypair = random();
  await store.save(keypair.publicKey(), keypair.secret());
  return keypair.publicKey();
}

/** The bytes a SEP-53 signature covers: sha256 of the prefix and the message. */
export function sep53Digest(message: string): Buffer {
  return Buffer.from(hash(Buffer.concat([Buffer.from("Stellar Signed Message:\n", "utf8"), Buffer.from(message, "utf8")])));
}

/**
 * A signer for the stored key, or `null` when the phone has no account yet.
 * The secret is read for each signature and checked against the address.
 */
export async function loadMemberSigner(store: KeyStore, passphrase: string): Promise<MemberSigner | null> {
  const address = await store.readAddress();
  if (!address) return null;

  const unlock = async (): Promise<Keypair> => {
    let secret: string | null;
    try {
      secret = await store.readSecret();
    } catch (error) {
      throw new KeyUnavailableError(error instanceof Error ? error.message : String(error));
    }
    if (!secret) throw new KeyUnavailableError("The KoloCred key is missing from this phone");
    const keypair = Keypair.fromSecret(secret);
    if (keypair.publicKey() !== address) throw new KeyUnavailableError("The stored key does not match this account");
    return keypair;
  };

  return {
    address,
    kind: "local",
    canSignMessage: true,
    async signTransaction(xdr) {
      const keypair = await unlock();
      const transaction = TransactionBuilder.fromXDR(xdr, passphrase);
      transaction.sign(keypair);
      return { signedTxXdr: transaction.toXDR(), signerAddress: address };
    },
    async signMessage(message) {
      const keypair = await unlock();
      return Buffer.from(keypair.sign(sep53Digest(message))).toString("base64");
    },
  };
}
