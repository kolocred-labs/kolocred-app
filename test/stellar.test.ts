import { describe, expect, it } from "vitest";
import { KeyUnavailableError } from "@/lib/keys";
import {
  TESTNET_PASSPHRASE,
  TESTNET_XLM,
  TxFailure,
  assetCode,
  clearAssetMetadataCache,
  isAccountId,
  isContractId,
  readAssetMetadata,
  readNetworkConfig,
  toTxFailure,
} from "@/lib/stellar";
import messages from "@/messages/en.json";

const FACTORY = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const RECORD = "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA";

describe("readNetworkConfig", () => {
  it("defaults to the public testnet with no contracts configured", () => {
    expect(readNetworkConfig({})).toEqual({
      network: "testnet",
      rpcUrl: "https://soroban-testnet.stellar.org",
      passphrase: TESTNET_PASSPHRASE,
      contracts: null,
      asset: { contract: TESTNET_XLM, code: "XLM" },
    });
  });

  it("accepts a custom https RPC URL", () => {
    const config = readNetworkConfig({ EXPO_PUBLIC_STELLAR_RPC_URL: "https://rpc.example.org" });
    expect(config.rpcUrl).toBe("https://rpc.example.org");
  });

  it("refuses mainnet and unknown networks", () => {
    expect(() => readNetworkConfig({ EXPO_PUBLIC_STELLAR_NETWORK: "mainnet" })).toThrow(/testnet/);
    expect(() => readNetworkConfig({ EXPO_PUBLIC_STELLAR_NETWORK: "futurenet" })).toThrow(/testnet/);
  });

  it("refuses an RPC URL that is not https", () => {
    expect(() => readNetworkConfig({ EXPO_PUBLIC_STELLAR_RPC_URL: "http://rpc.example.org" })).toThrow(/https/);
    expect(() => readNetworkConfig({ EXPO_PUBLIC_STELLAR_RPC_URL: "not a url" })).toThrow(/not a URL/);
  });

  it("refuses a passphrase from another network", () => {
    expect(() =>
      readNetworkConfig({ EXPO_PUBLIC_STELLAR_NETWORK_PASSPHRASE: "Public Global Stellar Network ; September 2015" }),
    ).toThrow(/passphrase/);
  });

  it("reads both contract ids", () => {
    const config = readNetworkConfig({
      EXPO_PUBLIC_FACTORY_CONTRACT_ID: FACTORY,
      EXPO_PUBLIC_RECORD_CONTRACT_ID: ` ${RECORD} `,
    });
    expect(config.contracts).toEqual({ factory: FACTORY, record: RECORD });
  });

  it("treats empty contract ids as not configured", () => {
    const config = readNetworkConfig({ EXPO_PUBLIC_FACTORY_CONTRACT_ID: "", EXPO_PUBLIC_RECORD_CONTRACT_ID: "" });
    expect(config.contracts).toBeNull();
  });

  it("refuses one contract id without the other", () => {
    expect(() => readNetworkConfig({ EXPO_PUBLIC_RECORD_CONTRACT_ID: RECORD })).toThrow(/both/);
  });

  it("refuses an account address or malformed id as a contract id", () => {
    expect(() =>
      readNetworkConfig({
        EXPO_PUBLIC_FACTORY_CONTRACT_ID: "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H",
        EXPO_PUBLIC_RECORD_CONTRACT_ID: RECORD,
      }),
    ).toThrow(/FACTORY_CONTRACT_ID is not a contract id/);
    expect(() =>
      readNetworkConfig({ EXPO_PUBLIC_FACTORY_CONTRACT_ID: FACTORY, EXPO_PUBLIC_RECORD_CONTRACT_ID: "C123" }),
    ).toThrow(/RECORD_CONTRACT_ID is not a contract id/);
  });
});

describe("asset settings", () => {
  it("reads a configured asset", () => {
    const config = readNetworkConfig({ EXPO_PUBLIC_ASSET_CONTRACT_ID: RECORD, EXPO_PUBLIC_ASSET_CODE: "USDC" });
    expect(config.asset).toEqual({ contract: RECORD, code: "USDC" });
  });

  it("refuses a bad asset id or code", () => {
    expect(() => readNetworkConfig({ EXPO_PUBLIC_ASSET_CONTRACT_ID: "XLM" })).toThrow(/ASSET_CONTRACT_ID/);
    expect(() => readNetworkConfig({ EXPO_PUBLIC_ASSET_CODE: "NOT A CODE" })).toThrow(/ASSET_CODE/);
  });

  it("names the configured asset and calls any other one units", () => {
    const config = readNetworkConfig({});
    expect(assetCode(config, TESTNET_XLM)).toBe("XLM");
    expect(assetCode(config, RECORD)).toBe(messages.circle.units);
  });
});

describe("address checks", () => {
  it("tells account and contract ids apart and checks the account checksum", () => {
    expect(isAccountId("GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H")).toBe(true);
    expect(isAccountId("GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2A")).toBe(false);
    expect(isAccountId(FACTORY)).toBe(false);
    expect(isContractId(FACTORY)).toBe(true);
  });
});

describe("toTxFailure", () => {
  it("turns a contract error into that contract's message", () => {
    const failure = toTxFailure(new Error("HostError: Error(Contract, #8)"), "circle");
    expect(failure).toBeInstanceOf(TxFailure);
    expect(failure.code).toBe(8);
    expect(failure.message).toBe(messages.errors.circle["8"]);
    expect(toTxFailure(new Error("Error(Contract, #3)"), "factory").message).toBe(messages.errors.factory["3"]);
  });

  it("uses the asset's message where the asset raised the code", () => {
    const failure = toTxFailure(new Error("Error(Contract, #10)"), "circle", { 10: messages.circle.notEnough });
    expect(failure.message).toBe(messages.circle.notEnough);
  });

  it("says so when signing was cancelled, and is generic for network failures", () => {
    expect(toTxFailure(new KeyUnavailableError("cancelled"), "circle").message).toBe(messages.keys.cancelled);
    expect(toTxFailure(new Error("socket hang up"), "circle").message).toBe(messages.tx.failed);
  });
});

describe("readAssetMetadata", () => {
  it("reads symbol and decimals from a non-XLM token contract and caches them for the session", async () => {
    clearAssetMetadataCache();
    const config = readNetworkConfig({});
    let calls = 0;
    const reader = async (_contract: string, method: string) => {
      calls += 1;
      if (method === "symbol") return "USDC:GISSUER";
      if (method === "decimals") return 6;
      return null;
    };
    const first = await readAssetMetadata(config, RECORD, reader);
    const second = await readAssetMetadata(config, RECORD, reader);
    expect(first).toEqual({ symbol: "USDC", decimals: 6, fallback: false });
    expect(second).toEqual(first);
    expect(calls).toBe(2);
  });

  it("maps native Stellar Asset Contract symbol to XLM", async () => {
    clearAssetMetadataCache();
    const config = readNetworkConfig({});
    const meta = await readAssetMetadata(config, TESTNET_XLM, async (_contract, method) => (method === "symbol" ? "native" : 7));
    expect(meta).toEqual({ symbol: "XLM", decimals: 7, fallback: false });
  });

  it("falls back to configured code with fallback=true when the contract read fails", async () => {
    clearAssetMetadataCache();
    const config = readNetworkConfig({});
    const failing = async () => {
      throw new Error("RPC down");
    };
    expect(await readAssetMetadata(config, TESTNET_XLM, failing)).toEqual({ symbol: "XLM", decimals: 7, fallback: true });
    expect(await readAssetMetadata(config, RECORD, failing)).toEqual({ symbol: messages.circle.units, decimals: 7, fallback: true });
  });
});
