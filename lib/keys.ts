/**
 * The member's Stellar key (docs/DECISIONS.md, "The member's key lives on
 * the phone, behind its lock"). New accounts generate a 24-word SEP-5 recovery
 * phrase (m/44'/148'/0') kept behind the same phone lock so a member can back
 * up and restore their account without ever sending the phrase anywhere.
 */
import { Keypair, TransactionBuilder, hash } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import { deriveStellarKeypair, generateMnemonic, normalizeMnemonic, validateMnemonic } from "@/lib/sep5";

/** Where the key is kept. `readSecret` and `readPhrase` require the phone's lock check. */
export interface KeyStore {
  readAddress(): Promise<string | null>;
  readSecret(): Promise<string | null>;
  save(address: string, secret: string): Promise<void>;
  clear(): Promise<void>;
  readPhrase?(): Promise<string | null>;
  savePhrase?(phrase: string): Promise<void>;
  readBackedUp?(): Promise<boolean>;
  markBackedUp?(): Promise<void>;
}

/** What screens need to sign the member's transactions and consents. */
export interface MemberSigner {
  address: string;
  signTransaction: (xdr: string, opts?: { networkPassphrase?: string; address?: string }) => Promise<{ signedTxXdr: string; signerAddress?: string }>;
  /** A SEP-53 signature over `message`, base64. */
  signMessage: (message: string) => Promise<string>;
}

/** Backup material returned only after the phone's lock check succeeds. */
export type BackupMaterial =
  | { kind: "phrase"; words: string[] }
  | { kind: "secret"; secret: string };

/** Raised when the key cannot be read: the phone check was cancelled, or the key is gone. */
export class KeyUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyUnavailableError";
  }
}

/**
 * Makes a new key and stores it. Refuses to replace a key that already exists.
 * When `random` is omitted, generates a 24-word SEP-5 recovery phrase (`m/44'/148'/0'`)
 * and saves it behind the phone's lock alongside the secret.
 */
export async function createMemberKey(store: KeyStore, random?: () => Keypair): Promise<string> {
  if (await store.readAddress()) throw new Error("This phone already has a KoloCred account");
  if (random) {
    const keypair = random();
    await store.save(keypair.publicKey(), keypair.secret());
    return keypair.publicKey();
  }
  const phrase = generateMnemonic(32);
  const keypair = deriveStellarKeypair(phrase, 0);
  await store.save(keypair.publicKey(), keypair.secret());
  if (store.savePhrase) await store.savePhrase(phrase);
  return keypair.publicKey();
}

/**
 * Restores an existing Stellar account from a BIP-39 / SEP-5 recovery phrase (`m/44'/148'/0'`).
 * Verifies the phrase checksum, checks the account exists on the network, and stores
 * the derived key and phrase in the phone's secure store.
 */
export async function restoreMemberKey(
  store: KeyStore,
  phrase: string,
  checkAccountExists: (address: string) => Promise<boolean>,
): Promise<string> {
  if (await store.readAddress()) throw new Error("This phone already has a KoloCred account");
  const normalized = normalizeMnemonic(phrase);
  if (!validateMnemonic(normalized)) {
    throw new Error("That recovery phrase is not valid. Check each word and try again.");
  }
  const keypair = deriveStellarKeypair(normalized, 0);
  const address = keypair.publicKey();
  const exists = await checkAccountExists(address);
  if (!exists) {
    throw new Error("No account for that recovery phrase was found on this network.");
  }
  await store.save(address, keypair.secret());
  if (store.savePhrase) await store.savePhrase(normalized);
  if (store.markBackedUp) await store.markBackedUp();
  return address;
}

/**
 * Reads backup material behind the phone's lock check. Never logs or sends it anywhere.
 * Returns the 24-word phrase for SEP-5 accounts, or the Stellar secret key for legacy
 * random-key accounts created before phrases were introduced (docs/DECISIONS.md).
 */
export async function readBackupMaterial(store: KeyStore): Promise<BackupMaterial> {
  const address = await store.readAddress();
  if (!address) throw new KeyUnavailableError("The KoloCred key is missing from this phone");
  let secret: string | null;
  try {
    secret = await store.readSecret();
  } catch (error) {
    throw new KeyUnavailableError(error instanceof Error ? error.message : String(error));
  }
  if (!secret) throw new KeyUnavailableError("The KoloCred key is missing from this phone");
  const keypair = Keypair.fromSecret(secret);
  if (keypair.publicKey() !== address) throw new KeyUnavailableError("The stored key does not match this account");

  if (store.readPhrase) {
    let phrase: string | null = null;
    try {
      phrase = await store.readPhrase();
    } catch (error) {
      throw new KeyUnavailableError(error instanceof Error ? error.message : String(error));
    }
    if (phrase) {
      const normalized = normalizeMnemonic(phrase);
      if (validateMnemonic(normalized) && deriveStellarKeypair(normalized, 0).publicKey() === address) {
        return { kind: "phrase", words: normalized.split(" ") };
      }
    }
  }
  return { kind: "secret", secret };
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
