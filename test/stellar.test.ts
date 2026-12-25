import { beforeEach, describe, expect, it, vi } from "vitest";
import { KeyUnavailableError } from "@/lib/keys";
import {
  TESTNET_PASSPHRASE,
  TESTNET_XLM,
  TxFailure,
  assetCode,
  clearAssetInfoCache,
  isAccountId,
  isContractId,
  readAssetInfo,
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

describe("readAssetInfo", () => {
  beforeEach(() => {
    clearAssetInfoCache();
  });

  it("uses the configured asset code and 7 decimals without calling RPC", async () => {
    const config = readNetworkConfig({});
    const read = vi.fn();
    await expect(readAssetInfo(config, TESTNET_XLM, read)).resolves.toEqual({
      code: "XLM",
      decimals: 7,
      fallback: false,
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("reads symbol() and decimals() for another token and caches them for the session", async () => {
    const config = readNetworkConfig({});
    const read = vi.fn((_cfg, _contract, method: string) => {
      if (method === "symbol") return Promise.resolve("USDC");
      if (method === "decimals") return Promise.resolve(6);
      return Promise.resolve(null);
    });

    await expect(readAssetInfo(config, RECORD, read)).resolves.toEqual({
      code: "USDC",
      decimals: 6,
      fallback: false,
    });
    await expect(readAssetInfo(config, RECORD, read)).resolves.toEqual({
      code: "USDC",
      decimals: 6,
      fallback: false,
    });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("falls back to the configured code with fallback=true when the RPC read fails", async () => {
    const config = readNetworkConfig({});
    const read = vi.fn(() => Promise.reject(new Error("rpc timeout")));
    await expect(readAssetInfo(config, RECORD, read)).resolves.toEqual({
      code: "XLM",
      decimals: 7,
      fallback: true,
    });
  });

  it("falls back with fallback=true when symbol or decimals is invalid", async () => {
    const config = readNetworkConfig({});
    const read = vi.fn((_cfg, _contract, method: string) => {
      if (method === "symbol") return Promise.resolve("   ");
      return Promise.resolve(6);
    });
    await expect(readAssetInfo(config, RECORD, read)).resolves.toEqual({
      code: "XLM",
      decimals: 7,
      fallback: true,
    });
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
