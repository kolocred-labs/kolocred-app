import { createHash } from "node:crypto";
import { Buffer } from "buffer";
import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { KeyUnavailableError, createMemberKey, loadMemberSigner, readBackupMaterial, restoreMemberKey, sep53Digest, type KeyStore } from "@/lib/keys";
import { deriveStellarKeypair, entropyToMnemonic, generateMnemonic, mnemonicToSeed, pickConfirmationIndices, validateMnemonic } from "@/lib/sep5";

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

describe("SEP-5 key derivation and backup", () => {
  it("matches official SEP-5 test vector 1 (12 words, m/44'/148'/0' and /1')", () => {
    const phrase = "illness spike retreat truth genius clock brain pass fit cave bargain toe";
    expect(validateMnemonic(phrase)).toBe(true);
    expect(Buffer.from(mnemonicToSeed(phrase)).toString("hex")).toBe(
      "e4a5a632e70943ae7f07659df1332160937fad82587216a4c64315a0fb39497ee4a01f76ddab4cba68147977f3a147b6ad584c41808e8238a07f6cc4b582f186",
    );
    expect(deriveStellarKeypair(phrase, 0).publicKey()).toBe("GDRXE2BQUC3AZNPVFSCEZ76NJ3WWL25FYFK6RGZGIEKWE4SOOHSUJUJ6");
    expect(deriveStellarKeypair(phrase, 1).publicKey()).toBe("GBAW5XGWORWVFE2XTJYDTLDHXTY2Q2MO73HYCGB3XMFMQ562Q2W2GJQX");
  });

  it("matches official SEP-5 test vector 2 (15 words, m/44'/148'/0' and /1')", () => {
    const phrase = "resource asthma orphan phone ice canvas fire useful arch jewel impose vague theory cushion top";
    expect(validateMnemonic(phrase)).toBe(true);
    expect(Buffer.from(mnemonicToSeed(phrase)).toString("hex")).toBe(
      "7b36d4e725b48695c3ffd2b4b317d5552cb157c1a26c46d36a05317f0d3053eb8b3b6496ba39ebd9312d10e3f9937b47a6790541e7c577da027a564862e92811",
    );
    expect(deriveStellarKeypair(phrase, 0).publicKey()).toBe("GAVXVW5MCK7Q66RIBWZZKZEDQTRXWCZUP4DIIFXCCENGW2P6W4OA34RH");
    expect(deriveStellarKeypair(phrase, 1).publicKey()).toBe("GDFCYVCICATX5YPJUDS22KM2GW5QU2KKSPPPT2IC5AQIU6TP3BZSLR5K");
  });

  it("generates valid 24-word mnemonics and rejects corrupted checksums", () => {
    const phrase = generateMnemonic(32);
    const words = phrase.split(" ");
    expect(words).toHaveLength(24);
    expect(validateMnemonic(phrase)).toBe(true);
    const tampered = [...words.slice(0, 23), words[23] === "abandon" ? "ability" : "abandon"].join(" ");
    expect(validateMnemonic(tampered)).toBe(false);
    expect(entropyToMnemonic(new Uint8Array(16))).toBe(
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    );
  });

  it("restores an existing account from a phrase and refuses missing accounts", async () => {
    const phrase = "illness spike retreat truth genius clock brain pass fit cave bargain toe";
    let savedPhrase: string | null = null;
    let backedUp = false;
    const store = memoryStore({
      readPhrase: async () => savedPhrase,
      savePhrase: async (p) => {
        savedPhrase = p;
      },
      readBackedUp: async () => backedUp,
      markBackedUp: async () => {
        backedUp = true;
      },
    });

    await expect(restoreMemberKey(store, phrase, async () => false)).rejects.toThrow(/No account/i);
    const address = await restoreMemberKey(store, phrase, async () => true);
    expect(address).toBe("GDRXE2BQUC3AZNPVFSCEZ76NJ3WWL25FYFK6RGZGIEKWE4SOOHSUJUJ6");
    expect(backedUp).toBe(true);

    const material = await readBackupMaterial(store);
    expect(material.kind).toBe("phrase");
    if (material.kind === "phrase") expect(material.words).toHaveLength(12);
  });

  it("provides the secret key fallback for legacy random-key accounts", async () => {
    const legacy = Keypair.random();
    const store = memoryStore({
      readAddress: async () => legacy.publicKey(),
      readSecret: async () => legacy.secret(),
      readPhrase: async () => null,
    });
    const material = await readBackupMaterial(store);
    expect(material).toEqual({ kind: "secret", secret: legacy.secret() });
  });

  it("picks 3 unique sorted confirmation word indices", () => {
    const indices = pickConfirmationIndices(24, 3);
    expect(indices).toHaveLength(3);
    expect(new Set(indices).size).toBe(3);
    expect(indices[0]! < indices[1]! && indices[1]! < indices[2]!).toBe(true);
    for (const idx of indices) expect(idx).toBeGreaterThanOrEqual(0);
    for (const idx of indices) expect(idx).toBeLessThan(24);
  });
});
