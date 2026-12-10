import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import { KeyUnavailableError } from "@/lib/keys";
import type { TextStore } from "@/lib/saved-circles";
import {
  buildSep7TxUri,
  clearWallet,
  connectFreighterAddress,
  createFreighterSigner,
  createSep7Signer,
  getFreighterApi,
  loadWallet,
  parseSep7SignedXdr,
  saveWallet,
  type FreighterApi,
} from "@/lib/wallet";

const PASSPHRASE = Networks.TESTNET;

function sampleUnsignedTx(source: string): string {
  const account = new Account(source, "100");
  return new TransactionBuilder(account, { fee: "100", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.manageData({ name: "kolocred", value: "test" }))
    .setTimeout(60)
    .build()
    .toXDR();
}

function memoryStore(): TextStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
  };
}

describe("SEP-7 URI builder and parser", () => {
  it("builds a properly encoded web+stellar:tx URI", () => {
    const kp = Keypair.random();
    const xdr = sampleUnsignedTx(kp.publicKey());
    const uri = buildSep7TxUri(xdr, {
      networkPassphrase: PASSPHRASE,
      callback: "url:https://kolocred-app.vercel.app/cb",
      msg: "Join Market Ajo",
    });

    expect(uri.startsWith("web+stellar:tx?")).toBe(true);
    const parsed = new URL(uri);
    expect(parsed.searchParams.get("xdr")).toBe(xdr);
    expect(parsed.searchParams.get("network_passphrase")).toBe(PASSPHRASE);
    expect(parsed.searchParams.get("callback")).toBe("url:https://kolocred-app.vercel.app/cb");
    expect(parsed.searchParams.get("msg")).toBe("Join Market Ajo");
  });

  it("rejects empty XDR when building a SEP-7 URI", () => {
    expect(() => buildSep7TxUri("   ")).toThrow(/required/i);
  });

  it("parses both raw signed XDR and callback URLs containing ?xdr=", () => {
    const kp = Keypair.random();
    const unsigned = sampleUnsignedTx(kp.publicKey());
    const tx = TransactionBuilder.fromXDR(unsigned, PASSPHRASE);
    tx.sign(kp);
    const signedXdr = tx.toXDR();

    expect(parseSep7SignedXdr(signedXdr, PASSPHRASE)).toBe(signedXdr);
    const callbackUrl = `https://kolocred-app.vercel.app/cb?xdr=${encodeURIComponent(signedXdr)}`;
    expect(parseSep7SignedXdr(callbackUrl, PASSPHRASE)).toBe(signedXdr);
  });

  it("rejects invalid XDR from a wallet", () => {
    expect(() => parseSep7SignedXdr("not-valid-xdr", PASSPHRASE)).toThrow(KeyUnavailableError);
    expect(() => parseSep7SignedXdr("", PASSPHRASE)).toThrow(KeyUnavailableError);
  });
});

describe("Freighter wallet signer", () => {
  it("detects Freighter only when signTransaction is present", () => {
    expect(getFreighterApi({})).toBeNull();
    const fakeApi: FreighterApi = {
      signTransaction: vi.fn(),
    };
    expect(getFreighterApi({ freighterApi: fakeApi })).toBe(fakeApi);
  });

  it("connects, signs transactions without holding a secret key, and handles SEP-53 availability", async () => {
    const kp = Keypair.random();
    const unsigned = sampleUnsignedTx(kp.publicKey());
    const signedTx = TransactionBuilder.fromXDR(unsigned, PASSPHRASE);
    signedTx.sign(kp);
    const signedXdr = signedTx.toXDR();

    const api: FreighterApi = {
      requestAccess: vi.fn(async () => ({ address: kp.publicKey() })),
      signTransaction: vi.fn(async () => ({ signedTxXdr: signedXdr, signerAddress: kp.publicKey() })),
    };

    const address = await connectFreighterAddress(api);
    expect(address).toBe(kp.publicKey());

    const signer = createFreighterSigner(address, PASSPHRASE, api);
    expect(signer.kind).toBe("wallet");
    expect(signer.canSignMessage).toBe(false);

    const res = await signer.signTransaction(unsigned, { networkPassphrase: PASSPHRASE });
    expect(res.signedTxXdr).toBe(signedXdr);
    await expect(signer.signMessage("KoloCred consent v1")).rejects.toThrow(KeyUnavailableError);
  });

  it("supports signMessage when Freighter exposes SEP-53 signMessage", async () => {
    const kp = Keypair.random();
    const api: FreighterApi = {
      signTransaction: vi.fn(async (xdr) => ({ signedTxXdr: xdr })),
      signMessage: vi.fn(async () => ({ signedMessage: "base64sig==" })),
    };
    const signer = createFreighterSigner(kp.publicKey(), PASSPHRASE, api);
    expect(signer.canSignMessage).toBe(true);
    await expect(signer.signMessage("KoloCred consent v1")).resolves.toBe("base64sig==");
  });
});

describe("SEP-7 signer and public-only wallet storage", () => {
  it("opens the SEP-7 URI, validates the returned signed XDR, and never stores secrets", async () => {
    const kp = Keypair.random();
    const unsigned = sampleUnsignedTx(kp.publicKey());
    const tx = TransactionBuilder.fromXDR(unsigned, PASSPHRASE);
    tx.sign(kp);
    const signedXdr = tx.toXDR();

    const opened: string[] = [];
    const signer = createSep7Signer(
      kp.publicKey(),
      PASSPHRASE,
      async (uri) => {
        opened.push(uri);
      },
      async () => signedXdr,
    );

    expect(signer.kind).toBe("wallet");
    expect(signer.canSignMessage).toBe(false);
    const signed = await signer.signTransaction(unsigned);
    expect(opened).toHaveLength(1);
    expect(opened[0]?.startsWith("web+stellar:tx?")).toBe(true);
    expect(signed.signedTxXdr).toBe(signedXdr);
    await expect(signer.signMessage("hello")).rejects.toThrow(KeyUnavailableError);

    const store = memoryStore();
    await saveWallet(store, { kind: "sep7", address: kp.publicKey() });
    const loaded = await loadWallet(store);
    expect(loaded).toEqual({ kind: "sep7", address: kp.publicKey() });
    // Verify no secret key material is stored anywhere in the store.
    const serialized = Array.from(store.data.values()).join(" ");
    expect(serialized).not.toContain(kp.secret());
    await clearWallet(store);
    expect(await loadWallet(store)).toBeNull();
  });
});
