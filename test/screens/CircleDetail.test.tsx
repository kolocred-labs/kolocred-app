import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationProvider } from "@/components/Navigation";
import type { CircleState } from "@/lib/circle";
import { CIRCLE_ADDRESS, MEMBER_A, MEMBER_B, MEMBER_C, TEST_CONFIG, makeCircle, makeMemberState, makeSigner } from "./fixtures";
import { renderScreen, type MountedScreen } from "./harness";
import { CircleDetail } from "@/screens/CircleDetail";

const stellarMocks = vi.hoisted(() => ({
  readCircle: vi.fn(),
  readPaid: vi.fn(),
  closeRound: vi.fn(),
  startCircle: vi.fn(),
  withdraw: vi.fn(),
  assetCode: vi.fn((_config: unknown, _asset: string) => "XLM"),
  nowSecs: vi.fn(() => 1_700_001_000n),
}));

const sessionState = vi.hoisted(() => ({
  signerAddress: "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7",
  rememberCircle: vi.fn(async () => undefined),
  forget: vi.fn(async () => undefined),
}));

vi.mock("@/lib/stellar", async () => {
  const actual = await vi.importActual<typeof import("@/lib/stellar")>("@/lib/stellar");
  return {
    ...actual,
    readCircle: stellarMocks.readCircle,
    readPaid: stellarMocks.readPaid,
    closeRound: stellarMocks.closeRound,
    startCircle: stellarMocks.startCircle,
    withdraw: stellarMocks.withdraw,
    assetCode: stellarMocks.assetCode,
    nowSecs: stellarMocks.nowSecs,
  };
});

vi.mock("@/components/MemberSession", () => ({
  useMember: () => ({
    config: TEST_CONFIG,
    session: { status: "ready", signer: makeSigner(sessionState.signerAddress) },
    createAccount: vi.fn(),
    circles: [{ address: CIRCLE_ADDRESS, name: "Market Ajo", addedAt: 1 }],
    rememberCircle: sessionState.rememberCircle,
    forget: sessionState.forget,
    creditApi: null,
  }),
  useReadyMember: () => ({
    config: TEST_CONFIG,
    session: { status: "ready", signer: makeSigner(sessionState.signerAddress) },
    signer: makeSigner(sessionState.signerAddress),
    createAccount: vi.fn(),
    circles: [{ address: CIRCLE_ADDRESS, name: "Market Ajo", addedAt: 1 }],
    rememberCircle: sessionState.rememberCircle,
    forget: sessionState.forget,
    creditApi: null,
  }),
}));


function activeCircle(overrides: Partial<CircleState> = {}): CircleState {
  return makeCircle({
    status: "active",
    round: 1,
    startedAt: 1_700_000_000n,
    roundSecs: 3_600n,
    graceSecs: 600n,
    pot: 100_000_000n,
    joined: new Map([
      [MEMBER_A, makeMemberState({ paidRound: 1 })],
      [MEMBER_B, makeMemberState({ paidRound: 0 })],
      [MEMBER_C, makeMemberState({ paidRound: 0 })],
    ]),
    ...overrides,
  });
}

describe("CircleDetail screen", () => {
  let mounted: MountedScreen | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionState.signerAddress = MEMBER_B;
    stellarMocks.readPaid.mockResolvedValue(new Map([[`${MEMBER_A}:1`, "on_time"]]));
  });

  afterEach(async () => {
    await mounted?.unmount();
    mounted = null;
  });

  async function mountDetail(circle: CircleState, now: bigint) {
    stellarMocks.nowSecs.mockReturnValue(now);
    stellarMocks.readCircle.mockResolvedValue(circle);
    mounted = await renderScreen(
      <NavigationProvider initial={[{ name: "home" }, { name: "circle", address: CIRCLE_ADDRESS }]}>
        <CircleDetail address={CIRCLE_ADDRESS} />
      </NavigationProvider>,
    );
    await mounted.flush();
    return mounted;
  }

  it("hides Close the round while the round is on time and shows Pay this round", async () => {
    const screen = await mountDetail(activeCircle(), 1_700_001_000n);
    expect(screen.findButton("Close the round")).toBeUndefined();
    expect(screen.findButton("Pay this round")).toBeDefined();
  });

  it("hides Close the round during the late grace period", async () => {
    const screen = await mountDetail(activeCircle(), 1_700_003_800n);
    expect(screen.findButton("Close the round")).toBeUndefined();
    expect(screen.findButton("Pay this round")).toBeDefined();
  });

  it("shows Close the round only once the round is closable and hides Pay this round", async () => {
    stellarMocks.closeRound.mockImplementation(async (_cfg, _signer, _addr, onState: (s: string) => void) => {
      onState("confirmed");
      return null;
    });
    const screen = await mountDetail(activeCircle(), 1_700_004_500n);
    const closeBtn = screen.findButton("Close the round");
    expect(closeBtn).toBeDefined();
    expect(screen.findButton("Pay this round")).toBeUndefined();

    await screen.press("Close the round");
    expect(stellarMocks.closeRound).toHaveBeenCalledTimes(1);
    expect(stellarMocks.closeRound.mock.calls[0]?.[2]).toBe(CIRCLE_ADDRESS);
  });

  it("hides Close the round when forming or finished and shows Withdraw when claimable", async () => {
    const finished = makeCircle({
      status: "finished",
      round: 3,
      startedAt: 1_700_000_000n,
      joined: new Map([
        [MEMBER_A, makeMemberState({ paidRound: 3, claimable: 100_000_000n })],
        [MEMBER_B, makeMemberState({ paidRound: 3, claimable: 100_000_000n })],
        [MEMBER_C, makeMemberState({ paidRound: 3, claimable: 100_000_000n })],
      ]),
    });
    const screen = await mountDetail(finished, 1_700_500_000n);
    expect(screen.findButton("Close the round")).toBeUndefined();
    expect(screen.findButton("Withdraw 10.00 XLM")).toBeDefined();
  });
});
