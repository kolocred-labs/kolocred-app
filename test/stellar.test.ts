import { describe, expect, it } from "vitest";
import { TESTNET_PASSPHRASE, readNetworkConfig } from "@/lib/stellar";

const FACTORY = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const RECORD = "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA";

describe("readNetworkConfig", () => {
  it("defaults to the public testnet with no contracts configured", () => {
    expect(readNetworkConfig({})).toEqual({
      network: "testnet",
      rpcUrl: "https://soroban-testnet.stellar.org",
      passphrase: TESTNET_PASSPHRASE,
      contracts: null,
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
