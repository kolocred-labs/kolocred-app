import type { CircleState, MemberState } from "@/lib/circle";
import type { MemberSigner } from "@/lib/keys";
import { TESTNET_PASSPHRASE, TESTNET_XLM, type NetworkConfig } from "@/lib/stellar";

export const CIRCLE_ADDRESS = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4";
export const RECORD_ADDRESS = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
export const MEMBER_A = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
export const MEMBER_B = "GB27QSTNNURQ625B2264B62L2M73B3755B7A3Q7B2V6N5G2M6Q3O5X2K";
export const MEMBER_C = "GC3D5RG3M4H6N2P7Q8R9S2T3U4V5W6X7Y8Z2A3B4C5D6E7F2G3H4I5J6";
export const OUTSIDER = "GD4E6SH4N5I7O3Q8R9S2T3U4V5W6X7Y8Z2A3B4C5D6E7F2G3H4I5J7K7";

export const TEST_CONFIG: NetworkConfig = {
  network: "testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  passphrase: TESTNET_PASSPHRASE,
  contracts: { factory: CIRCLE_ADDRESS, record: RECORD_ADDRESS },
  asset: { contract: TESTNET_XLM, code: "XLM" },
};

export function makeSigner(address = MEMBER_B): MemberSigner {
  return {
    address,
    signTransaction: async (xdr) => ({ signedTxXdr: xdr, signerAddress: address }),
    signMessage: async () => "c2lnbmF0dXJl",
  };
}

export function makeMemberState(overrides: Partial<MemberState> = {}): MemberState {
  return {
    collateral: 100_000_000n,
    debt: 0n,
    shortfall: 0n,
    claimable: 0n,
    defaulted: false,
    paidRound: 0,
    ...overrides,
  };
}

export function makeCircle(overrides: Partial<CircleState> = {}): CircleState {
  return {
    address: CIRCLE_ADDRESS,
    organizer: MEMBER_A,
    asset: TESTNET_XLM,
    contribution: 100_000_000n,
    members: [MEMBER_A, MEMBER_B, MEMBER_C],
    roundSecs: 86_400n,
    graceSecs: 3_600n,
    record: RECORD_ADDRESS,
    status: "forming",
    round: 0,
    startedAt: null,
    pot: 0n,
    recovered: 0n,
    joined: new Map([[MEMBER_A, makeMemberState()]]),
    ...overrides,
  };
}
