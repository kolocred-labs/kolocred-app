import { createHash } from "node:crypto";
import { Buffer } from "buffer";
import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { KeyUnavailableError, createMemberKey, loadMemberSigner, sep53Digest, type KeyStore } from "@/lib/keys";

const PASSPHRASE = Networks.TESTNET;

type Saved = { address: string; secret: string } | null;

function memoryStore(overrides: Partial<KeyStore> = {}): KeyStore & { saved: Saved } {
  const store: KeyStore & { saved: Saved } = {
    saved: null,
    readAddress: async (): Promise<string | null> => store.saved?.address ?? null,
    readSecret: async (): Promise<string | null> => store.saved?.secret ?? null,
    save: async (address: string, secret: string) => {
      store.saved = { address, secret };
    },
    clear: async () => {
      store.saved = null;
    },
    ...overrides,
  };
  return store;
}

function unsignedTx(source: string): string {
  return new TransactionBuilder(new Account(source, "1"), { fee: "100", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.bumpSequence({ bumpTo: "2" }))
    .setTimeout(300)
    .build()
    .toXDR();
}

describe("createMemberKey", () => {
  it("makes a key, stores both halves and returns the address", async () => {
    const store = memoryStore();
    const address = await createMemberKey(store);
    expect(address).toMatch(/^G[A-Z2-7]{55}$/);
    expect(store.saved?.address).toBe(address);
    expect(Keypair.fromSecret(store.saved?.secret ?? "").publicKey()).toBe(address);
  });

  it("never replaces an existing key", async () => {
    const store = memoryStore();
    const first = await createMemberKey(store);
    await expect(createMemberKey(store)).rejects.toThrow(/already/);
    expect(store.saved?.address).toBe(first);
  });
});

describe("loadMemberSigner", () => {
  it("is null on a phone without an account", async () => {
    await expect(loadMemberSigner(memoryStore(), PASSPHRASE)).resolves.toBeNull();
  });

  it("signs with the stored key", async () => {
    const store = memoryStore();
    const address = await createMemberKey(store);
    const signer = await loadMemberSigner(store, PASSPHRASE);
    if (!signer) throw new Error("no signer");
    const { signedTxXdr, signerAddress } = await signer.signTransaction(unsignedTx(address));
    expect(signerAddress).toBe(address);
    const signed = TransactionBuilder.fromXDR(signedTxXdr, PASSPHRASE);
    expect(signed.signatures).toHaveLength(1);
    expect(Keypair.fromPublicKey(address).verify(signed.hash(), signed.signatures[0]!.signature)).toBe(true);
  });

  it("reports a cancelled phone check or a missing secret without signing", async () => {
    const address = Keypair.random().publicKey();
    const cancelled = memoryStore({ readAddress: async () => address, readSecret: async () => Promise.reject(new Error("User canceled the authentication")) });
    const missing = memoryStore({ readAddress: async () => address, readSecret: async () => null });
    for (const store of [cancelled, missing]) {
      const signer = await loadMemberSigner(store, PASSPHRASE);
      await expect(signer?.signTransaction(unsignedTx(address))).rejects.toThrow(KeyUnavailableError);
    }
  });

  it("refuses a stored secret that belongs to another address", async () => {
    const other = Keypair.random();
    const store = memoryStore({ readAddress: async () => Keypair.random().publicKey(), readSecret: async () => other.secret() });
    const signer = await loadMemberSigner(store, PASSPHRASE);
    await expect(signer?.signTransaction(unsignedTx(other.publicKey()))).rejects.toThrow(/does not match/);
  });
});

describe("signMessage", () => {
  it("makes a SEP-53 signature the credit API can verify", async () => {
    const store = memoryStore();
    const address = await createMemberKey(store);
    const signer = await loadMemberSigner(store, PASSPHRASE);
    if (!signer) throw new Error("no signer");
    const message = "KoloCred consent v1\nnetwork: testnet\nmember: " + address;
    const signature = Buffer.from(await signer.signMessage(message), "base64");
    expect(Keypair.fromPublicKey(address).verify(sep53Digest(message), signature)).toBe(true);
    expect(Keypair.fromPublicKey(address).verify(sep53Digest(message + "x"), signature)).toBe(false);
  });

  it("matches the SEP-53 digest of a known message", () => {
    // sha256("Stellar Signed Message:\nHello, World!")
    expect(sep53Digest("Hello, World!").toString("hex")).toBe(createHash("sha256").update("Stellar Signed Message:\nHello, World!").digest("hex"));
  });
});
