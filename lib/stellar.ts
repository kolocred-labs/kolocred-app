/**
 * The only module that knows about the Stellar network. Components never
 * build transactions or read network settings themselves.
 *
 * M0: network and contract configuration. M3 adds signing, the generated
 * contract bindings and the member flows (docs/SCREENS.md).
 */

export interface NetworkConfig {
  network: "testnet";
  rpcUrl: string;
  passphrase: string;
  /** `null` until the contracts are deployed and their ids configured. */
  contracts: { factory: string; record: string } | null;
}

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

type PublicEnv = Record<string, string | undefined>;

const CONTRACT_ID = /^C[A-Z2-7]{55}$/;

function readContractIds(env: PublicEnv): NetworkConfig["contracts"] {
  const factory = env.EXPO_PUBLIC_FACTORY_CONTRACT_ID?.trim() ?? "";
  const record = env.EXPO_PUBLIC_RECORD_CONTRACT_ID?.trim() ?? "";
  if (!factory && !record) return null;
  if (!factory || !record) {
    throw new Error("Set both EXPO_PUBLIC_FACTORY_CONTRACT_ID and EXPO_PUBLIC_RECORD_CONTRACT_ID, or neither");
  }
  for (const [name, id] of [
    ["EXPO_PUBLIC_FACTORY_CONTRACT_ID", factory],
    ["EXPO_PUBLIC_RECORD_CONTRACT_ID", record],
  ] as const) {
    if (!CONTRACT_ID.test(id)) throw new Error(`${name} is not a contract id (C followed by 55 characters)`);
  }
  return { factory, record };
}

/**
 * Reads the public network settings. The app is testnet-only until the
 * mainnet milestone, so any other network is refused rather than ignored.
 */
export function readNetworkConfig(env: PublicEnv): NetworkConfig {
  const network = env.EXPO_PUBLIC_STELLAR_NETWORK ?? "testnet";
  if (network !== "testnet") {
    throw new Error(`EXPO_PUBLIC_STELLAR_NETWORK must be "testnet" until the mainnet milestone, got "${network}"`);
  }

  const rpcUrl = env.EXPO_PUBLIC_STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org";
  let parsed: URL;
  try {
    parsed = new URL(rpcUrl);
  } catch {
    throw new Error(`EXPO_PUBLIC_STELLAR_RPC_URL is not a URL: "${rpcUrl}"`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error("EXPO_PUBLIC_STELLAR_RPC_URL must use https");
  }

  const passphrase = env.EXPO_PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? TESTNET_PASSPHRASE;
  if (passphrase !== TESTNET_PASSPHRASE) {
    throw new Error("EXPO_PUBLIC_STELLAR_NETWORK_PASSPHRASE does not match the testnet passphrase");
  }

  return { network, rpcUrl, passphrase, contracts: readContractIds(env) };
}
