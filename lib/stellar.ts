/**
 * The only module that knows about the Stellar network. Components never
 * build transactions or read network settings themselves.
 *
 * Network configuration, circle and record reads, and the member's
 * transactions (docs/SCREENS.md).
 */
import { Account, Address, Keypair, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { decodeCircle, decodeOutcome, paidKey, roundsSoFar, type CircleState, type Outcome } from "@/lib/circle";
import { Client as CircleClient } from "@/lib/contracts/circle";
import { Client as FactoryClient } from "@/lib/contracts/factory";
import { Client as RecordClient } from "@/lib/contracts/record";
import { contractErrorCode, contractErrorMessage, type ErrorSource } from "@/lib/errors";
import { STELLAR_DECIMALS } from "@/lib/format";
import { KeyUnavailableError, type MemberSigner } from "@/lib/keys";
import messages from "@/messages/en.json";

export interface NetworkConfig {
  network: "testnet";
  rpcUrl: string;
  passphrase: string;
  /** `null` until the contracts are deployed and their ids configured. */
  contracts: { factory: string; record: string } | null;
  /** The asset new circles save in (docs/DECISIONS.md, "Circles on testnet save in XLM"). */
  asset: { contract: string; code: string };
}

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
/** Testnet XLM's Stellar Asset Contract. */
export const TESTNET_XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

type PublicEnv = Record<string, string | undefined>;

const CONTRACT_ID = /^C[A-Z2-7]{55}$/;
const ACCOUNT_ID = /^G[A-Z2-7]{55}$/;
const ASSET_CODE = /^[A-Za-z0-9]{1,12}$/;

export const isContractId = (text: string): boolean => CONTRACT_ID.test(text);
export const isAccountId = (text: string): boolean => {
  if (!ACCOUNT_ID.test(text)) return false;
  try {
    Keypair.fromPublicKey(text);
    return true;
  } catch {
    return false;
  }
};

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

function readAsset(env: PublicEnv): NetworkConfig["asset"] {
  const contract = env.EXPO_PUBLIC_ASSET_CONTRACT_ID?.trim() || TESTNET_XLM;
  const code = env.EXPO_PUBLIC_ASSET_CODE?.trim() || "XLM";
  if (!CONTRACT_ID.test(contract)) throw new Error("EXPO_PUBLIC_ASSET_CONTRACT_ID is not a contract id (C followed by 55 characters)");
  if (!ASSET_CODE.test(code)) throw new Error("EXPO_PUBLIC_ASSET_CODE must be 1 to 12 letters or digits");
  return { contract, code };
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

  return { network, rpcUrl, passphrase, contracts: readContractIds(env), asset: readAsset(env) };
}

/**
 * The public settings built into the app. Expo inlines each variable only
 * where it is read by its full name, so they are listed one by one.
 */
export function appConfig(): NetworkConfig {
  return readNetworkConfig({
    EXPO_PUBLIC_STELLAR_NETWORK: process.env.EXPO_PUBLIC_STELLAR_NETWORK,
    EXPO_PUBLIC_STELLAR_RPC_URL: process.env.EXPO_PUBLIC_STELLAR_RPC_URL,
    EXPO_PUBLIC_STELLAR_NETWORK_PASSPHRASE: process.env.EXPO_PUBLIC_STELLAR_NETWORK_PASSPHRASE,
    EXPO_PUBLIC_FACTORY_CONTRACT_ID: process.env.EXPO_PUBLIC_FACTORY_CONTRACT_ID,
    EXPO_PUBLIC_RECORD_CONTRACT_ID: process.env.EXPO_PUBLIC_RECORD_CONTRACT_ID,
    EXPO_PUBLIC_ASSET_CONTRACT_ID: process.env.EXPO_PUBLIC_ASSET_CONTRACT_ID,
    EXPO_PUBLIC_ASSET_CODE: process.env.EXPO_PUBLIC_ASSET_CODE,
  });
}

/** The code to show next to a circle's amounts: the configured one, or the raw unit. */
export function assetCode(config: NetworkConfig, asset: string): string {
  return asset === config.asset.contract ? config.asset.code : messages.circle.units;
}

export interface AssetInfo {
  code: string;
  decimals: number;
  fallback: boolean;
}

export type ContractReadFn = (config: NetworkConfig, contract: string, method: string, args: xdr.ScVal[]) => Promise<unknown>;

const assetInfoCache = new Map<string, Promise<AssetInfo>>();

/** Clears the in-session token metadata cache (used in tests). */
export function clearAssetInfoCache(): void {
  assetInfoCache.clear();
}

function parseDecimals(raw: unknown): number | null {
  const value = typeof raw === "bigint" ? Number(raw) : raw;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 18) {
    return null;
  }
  return value;
}

/**
 * Reads `symbol()` and `decimals()` from a circle's token contract once per
 * session (cached in memory). The configured asset uses `config.asset.code`
 * directly; any read failure falls back to the configured code and marks
 * `fallback: true` so the UI can explain it.
 */
export function readAssetInfo(config: NetworkConfig, asset: string, read: ContractReadFn = simulateRead): Promise<AssetInfo> {
  if (asset === config.asset.contract) {
    return Promise.resolve({ code: config.asset.code, decimals: STELLAR_DECIMALS, fallback: false });
  }

  const key = `${config.rpcUrl}:${asset}`;
  const cached = assetInfoCache.get(key);
  if (cached) return cached;

  const lookup = (async (): Promise<AssetInfo> => {
    try {
      const [rawSymbol, rawDecimals] = await Promise.all([read(config, asset, "symbol", []), read(config, asset, "decimals", [])]);
      const code = typeof rawSymbol === "string" ? rawSymbol.trim() : "";
      const decimals = parseDecimals(rawDecimals);
      if (!code || decimals === null) {
        return { code: config.asset.code, decimals: STELLAR_DECIMALS, fallback: true };
      }
      return { code, decimals, fallback: false };
    } catch {
      return { code: config.asset.code, decimals: STELLAR_DECIMALS, fallback: true };
    }
  })();

  assetInfoCache.set(key, lookup);
  return lookup;
}

/**
 * How long one RPC request may take. Without a limit a request dropped by a
 * bad mobile connection would wait forever and the screen would never leave
 * its loading state.
 */
const RPC_TIMEOUT_MS = 30_000;

function rpcServer(config: NetworkConfig): rpc.Server {
  return new rpc.Server(config.rpcUrl, { timeout: RPC_TIMEOUT_MS });
}

/** The ledger's clock is close to the phone's; screens use the phone's, in seconds. */
export const nowSecs = (): bigint => BigInt(Math.floor(Date.now() / 1000));

function contractDataKey(contract: string, key: xdr.ScVal): xdr.LedgerKey {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contract).toScAddress(),
      key,
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
}

/** The contract data in a ledger entry; throws for any other kind of entry. */
function contractData(entry: rpc.Api.LedgerEntryResult) {
  const data = entry.val;
  if (!("contractData" in data)) throw new Error("not a contract data entry");
  return data.contractData;
}

/** `getLedgerEntries` takes at most 200 keys per request. */
const ENTRIES_PER_REQUEST = 200;

/** A circle that is not one of KoloCred's, or not a contract at all. */
export class NotACircleError extends Error {
  constructor() {
    super(messages.circle.notACircle);
    this.name = "NotACircleError";
  }
}

/**
 * Reads a circle's whole state in one request: the contract's instance
 * storage (docs/DECISIONS.md, "Circle screens read the circle's storage").
 * Refuses a contract that does not write to this app's record contract.
 */
export async function readCircle(config: NetworkConfig, address: string): Promise<CircleState> {
  if (!config.contracts) throw new Error("The KoloCred contract ids are not configured");
  if (!CONTRACT_ID.test(address)) throw new NotACircleError();
  const response = await rpcServer(config).getLedgerEntries(contractDataKey(address, xdr.ScVal.scvLedgerKeyContractInstance()));
  const entry = response.entries[0];
  if (!entry) throw new NotACircleError();
  let circle: CircleState;
  try {
    const value = contractData(entry).val;
    if (!("instance" in value)) throw new Error("not a contract instance");
    const storage = value.instance.storage ?? [];
    circle = decodeCircle(
      address,
      storage.map((item: { key: xdr.ScVal; val: xdr.ScVal }): [unknown, unknown] => [scValToNative(item.key), scValToNative(item.val)]),
    );
  } catch {
    throw new NotACircleError();
  }
  if (circle.record !== config.contracts.record) throw new NotACircleError();
  return circle;
}

/**
 * Every stored outcome of the circle's rounds so far, keyed by `paidKey`,
 * read from the circle's `Paid(member, round)` entries.
 */
export async function readPaid(config: NetworkConfig, circle: CircleState): Promise<Map<string, Outcome>> {
  const wanted = circle.members.flatMap((member) => roundsSoFar(circle).map((round) => ({ member, round })));
  const paid = new Map<string, Outcome>();
  const server = rpcServer(config);
  for (let index = 0; index < wanted.length; index += ENTRIES_PER_REQUEST) {
    const keys = wanted
      .slice(index, index + ENTRIES_PER_REQUEST)
      .map(({ member, round }) =>
        contractDataKey(circle.address, xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Paid"), new Address(member).toScVal(), nativeToScVal(round, { type: "u32" })])),
      );
    const response = await server.getLedgerEntries(...keys);
    for (const entry of response.entries) {
      const data = contractData(entry);
      const key = scValToNative(data.key) as unknown;
      const outcome = decodeOutcome(scValToNative(data.val));
      if (Array.isArray(key) && typeof key[1] === "string" && typeof key[2] === "number" && outcome) {
        paid.set(paidKey(key[1], key[2]), outcome);
      }
    }
  }
  return paid;
}

/** Simulates a read-only call; the source account need not exist. */
async function simulateRead(config: NetworkConfig, contract: string, method: string, args: xdr.ScVal[]): Promise<unknown> {
  const source = new Account(Keypair.random().publicKey(), "0");
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: config.passphrase })
    .addOperation(Operation.invokeContractFunction({ contract, function: method, args }))
    .setTimeout(30)
    .build();
  const simulation = await rpcServer(config).simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulation)) throw new Error(simulation.error);
  const result = simulation.result?.retval;
  return result ? scValToNative(result) : null;
}

/** `holder`'s balance of `asset` (a Stellar Asset Contract), in its smallest unit. */
export async function readBalance(config: NetworkConfig, asset: string, holder: string): Promise<bigint> {
  const value = await simulateRead(config, asset, "balance", [new Address(holder).toScVal()]);
  return typeof value === "bigint" ? value : 0n;
}

export interface RecordSummary {
  onTime: number;
  late: number;
  missed: number;
  saved: bigint;
  circlesCompleted: number;
  circlesDefaulted: number;
}

/** The member's savings record, as the record contract keeps it. */
export async function readSummary(config: NetworkConfig, member: string): Promise<RecordSummary> {
  if (!config.contracts) throw new Error("The KoloCred contract ids are not configured");
  const record = new RecordClient({ rpcUrl: config.rpcUrl, networkPassphrase: config.passphrase, contractId: config.contracts.record });
  const summary = (await record.summary({ member })).result;
  return {
    onTime: summary.on_time,
    late: summary.late,
    missed: summary.missed,
    saved: BigInt(summary.saved),
    circlesCompleted: summary.circles_completed,
    circlesDefaulted: summary.circles_defaulted,
  };
}

/**
 * Whether `address` exists on the network (a new key needs funding first).
 * Reads the ledger entry directly: the SDK's `getAccount` reports network
 * errors as "Account not found", which would hide a failed request.
 */
export async function accountExists(config: NetworkConfig, address: string): Promise<boolean> {
  const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: Keypair.fromPublicKey(address).xdrAccountId() }));
  const response = await rpcServer(config).getLedgerEntries(key);
  return response.entries.length > 0;
}

/** Gives a new testnet account its starting XLM. Testnet only. */
export async function fundTestnetAccount(config: NetworkConfig, address: string): Promise<void> {
  if (config.network !== "testnet") throw new Error("Friendbot only exists on testnet");
  const response = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(address)}`);
  if (!response.ok && !(await accountExists(config, address))) {
    throw new Error(`Friendbot could not fund the account (HTTP ${String(response.status)})`);
  }
}

/** The states a transaction moves through, in order. */
export type TxState = "preparing" | "signing" | "submitted" | "confirmed";
type OnState = (state: TxState) => void;

/** A failed transaction, with the sentence the member sees. */
export class TxFailure extends Error {
  constructor(
    message: string,
    /** The contract error code, when a contract refused. */
    readonly code: number | null,
    /** What actually went wrong, for logs; never shown to the member. */
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = "TxFailure";
  }
}

/**
 * Translates anything a transaction throws into a `TxFailure`. `overrides`
 * replaces the message for codes that, in this call, come from another
 * contract (the asset's), not from `source`.
 */
export function toTxFailure(error: unknown, source: ErrorSource, overrides: Readonly<Record<number, string>> = {}): TxFailure {
  if (error instanceof TxFailure) return error;
  if (error instanceof KeyUnavailableError) return new TxFailure(messages.keys.cancelled, null, error);
  const text = error instanceof Error ? error.message : String(error);
  const code = contractErrorCode(text);
  if (code === null) return new TxFailure(messages.tx.failed, null, error);
  return new TxFailure(overrides[code] ?? contractErrorMessage(source, code), code, error);
}

/** The Stellar Asset Contract's error when an account holds less than it sends. */
const TOKEN_BALANCE_ERROR = 10;
/** The Stellar Asset Contract's error when an account cannot hold the asset. */
const TOKEN_TRUSTLINE_MISSING = 13;

/**
 * Simulates, signs with the member's key, submits and waits for one call. A
 * refused simulation fails with the contract's error before the phone asks
 * to unlock the key.
 */
async function runTx<C, T>(
  makeClient: (options: { rpcUrl: string; networkPassphrase: string; publicKey: string; signTransaction: MemberSigner["signTransaction"] }) => C,
  config: NetworkConfig,
  signer: MemberSigner,
  call: (client: C) => Promise<AssembledTransaction<T>>,
  onState: OnState,
  source: ErrorSource,
  overrides?: Readonly<Record<number, string>>,
): Promise<T> {
  try {
    onState("preparing");
    const client = makeClient({
      rpcUrl: config.rpcUrl,
      networkPassphrase: config.passphrase,
      publicKey: signer.address,
      signTransaction: signer.signTransaction,
    });
    const tx = await call(client);
    if (tx.simulation && rpc.Api.isSimulationError(tx.simulation)) throw new Error(tx.simulation.error);
    onState("signing");
    await tx.sign();
    onState("submitted");
    const sent = await tx.send();
    onState("confirmed");
    return sent.result;
  } catch (error) {
    throw toTxFailure(error, source, overrides);
  }
}

function circleTx<T>(
  config: NetworkConfig,
  signer: MemberSigner,
  circle: string,
  call: (client: CircleClient) => Promise<AssembledTransaction<T>>,
  onState: OnState,
  overrides?: Readonly<Record<number, string>>,
): Promise<T> {
  return runTx((options) => new CircleClient({ ...options, contractId: circle }), config, signer, call, onState, "circle", overrides);
}

/** In `join` and `contribute` the circle never raises 10 or 13; the asset does. */
const PAYMENT_OVERRIDES = { [TOKEN_BALANCE_ERROR]: messages.circle.notEnough, [TOKEN_TRUSTLINE_MISSING]: messages.circle.noTrustline };

export interface NewCircle {
  contribution: bigint;
  /** In payout order. */
  members: string[];
  roundSecs: bigint;
  graceSecs: bigint;
}

/** Creates a circle with this member as organizer; returns its address. */
export function createCircle(config: NetworkConfig, signer: MemberSigner, circle: NewCircle, onState: OnState): Promise<string> {
  const contracts = config.contracts;
  if (!contracts) throw new Error("The KoloCred contract ids are not configured");
  return runTx(
    (options) => new FactoryClient({ ...options, contractId: contracts.factory }),
    config,
    signer,
    (factory) =>
      factory.create_circle({
        config: {
          organizer: signer.address,
          asset: config.asset.contract,
          contribution: circle.contribution,
          members: circle.members,
          round_secs: circle.roundSecs,
          grace_secs: circle.graceSecs,
        },
      }),
    onState,
    "factory",
  );
}

export function joinCircle(config: NetworkConfig, signer: MemberSigner, circle: string, onState: OnState): Promise<null> {
  return circleTx(config, signer, circle, (c) => c.join({ member: signer.address }), onState, PAYMENT_OVERRIDES);
}

export function startCircle(config: NetworkConfig, signer: MemberSigner, circle: string, onState: OnState): Promise<null> {
  return circleTx(config, signer, circle, (c) => c.start(), onState);
}

export function contribute(config: NetworkConfig, signer: MemberSigner, circle: string, onState: OnState): Promise<null> {
  return circleTx(config, signer, circle, (c) => c.contribute({ member: signer.address }), onState, PAYMENT_OVERRIDES);
}

export function closeRound(config: NetworkConfig, signer: MemberSigner, circle: string, onState: OnState): Promise<null> {
  return circleTx(config, signer, circle, (c) => c.close_round(), onState);
}

export function withdraw(config: NetworkConfig, signer: MemberSigner, circle: string, onState: OnState): Promise<null> {
  return circleTx(config, signer, circle, (c) => c.withdraw({ member: signer.address }), onState);
}
