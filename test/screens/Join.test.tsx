import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationProvider, type Route } from "@/components/Navigation";
import type { CircleState } from "@/lib/circle";
import { CIRCLE_ADDRESS, MEMBER_A, MEMBER_B, MEMBER_C, OUTSIDER, TEST_CONFIG, makeCircle, makeSigner } from "./fixtures";
import { renderScreen, type MountedScreen } from "./harness";
import { Join } from "@/screens/Join";
import { NotACircleError } from "@/lib/stellar";

const stellarMocks = vi.hoisted(() => ({
  readCircle: vi.fn(),
  readPaid: vi.fn(),
  readBalance: vi.fn(),
  joinCircle: vi.fn(),
  assetCode: vi.fn((_config: unknown, _asset: string) => "XLM"),
  nowSecs: vi.fn(() => 1_700_000_000n),
}));

const sessionState = vi.hoisted(() => ({
  signerAddress: "GB27QSTNNURQ625B2264B62L2M73B3755B7A3Q7B2V6N5G2M6Q3O5X2K",
  rememberCircle: vi.fn(async () => undefined),
  forget: vi.fn(async () => undefined),
  circles: [{ address: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4", name: "Market Ajo", addedAt: 1 }],
}));

vi.mock("@/lib/stellar", async () => {
  const actual = await vi.importActual<typeof import("@/lib/stellar")>("@/lib/stellar");
  return {
    ...actual,
    readCircle: stellarMocks.readCircle,
    readPaid: stellarMocks.readPaid,
    readBalance: stellarMocks.readBalance,
    joinCircle: stellarMocks.joinCircle,
    assetCode: stellarMocks.assetCode,
    nowSecs: stellarMocks.nowSecs,
  };
});

vi.mock("@/components/MemberSession", () => ({
  useMember: () => ({
    config: TEST_CONFIG,
    session: { status: "ready", signer: makeSigner(sessionState.signerAddress) },
    createAccount: vi.fn(),
    circles: sessionState.circles,
    rememberCircle: sessionState.rememberCircle,
    forget: sessionState.forget,
    creditApi: null,
  }),
  useReadyMember: () => ({
    config: TEST_CONFIG,
    session: { status: "ready", signer: makeSigner(sessionState.signerAddress) },
    signer: makeSigner(sessionState.signerAddress),
    createAccount: vi.fn(),
    circles: sessionState.circles,
    rememberCircle: sessionState.rememberCircle,
    forget: sessionState.forget,
    creditApi: null,
  }),
}));


describe("Join screen", () => {
  let mounted: MountedScreen | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionState.signerAddress = MEMBER_B;
    sessionState.circles = [{ address: CIRCLE_ADDRESS, name: "Market Ajo", addedAt: 1 }];
    stellarMocks.readPaid.mockResolvedValue(new Map());
    stellarMocks.readBalance.mockResolvedValue(500_000_000n);
  });

  afterEach(async () => {
    await mounted?.unmount();
    mounted = null;
  });

  async function mountJoin(circle: CircleState, initial: Route[] = [{ name: "home" }, { name: "join", address: CIRCLE_ADDRESS }]) {
    stellarMocks.readCircle.mockResolvedValue(circle);
    mounted = await renderScreen(
      <NavigationProvider initial={initial}>
        <Join address={CIRCLE_ADDRESS} />
      </NavigationProvider>,
    );
    await mounted.flush();
    return mounted;
  }

  it("shows the member's turn, rounds, collateral, balance and enables joining before paying", async () => {
    const screen = await mountJoin(makeCircle({ members: [MEMBER_A, MEMBER_B, MEMBER_C] }));
    const text = screen.text();

    expect(text).toContain("Join Market Ajo");
    expect(text).toContain("10.00 XLM");
    expect(text).toContain("Round 2");
    expect(text).toContain("Collateral, paid now");
    expect(text).toContain("Members who have joined: 1 / 3");
    expect(text).toContain("Your balance: 50.00 XLM");

    const confirmBtn = screen.findButton("Join and pay 10.00 XLM");
    expect(confirmBtn).toBeDefined();
    expect(confirmBtn?.disabled).toBe(false);
  });

  it("calls joinCircle at the lib/stellar boundary when confirmed", async () => {
    stellarMocks.joinCircle.mockImplementation(async (_cfg, _signer, _addr, onState: (s: string) => void) => {
      onState("confirmed");
      return null;
    });
    const screen = await mountJoin(makeCircle());
    await screen.press("Join and pay 10.00 XLM");

    expect(stellarMocks.joinCircle).toHaveBeenCalledTimes(1);
    expect(stellarMocks.joinCircle.mock.calls[0]?.[2]).toBe(CIRCLE_ADDRESS);
  });

  it("disables the confirm button when the viewer is not on the member list", async () => {
    sessionState.signerAddress = OUTSIDER;
    const screen = await mountJoin(makeCircle());

    expect(screen.text()).toContain("You are not on this circle's member list.");
    const confirmBtn = screen.findButton("Join and pay 10.00 XLM");
    expect(confirmBtn?.disabled).toBe(true);
  });

  it("disables the confirm button when the circle is already active", async () => {
    const screen = await mountJoin(makeCircle({ status: "active", round: 1, startedAt: 1_700_000_000n }));
    const confirmBtn = screen.findButton("Join and pay 10.00 XLM");
    expect(confirmBtn?.disabled).toBe(true);
  });

  it("shows a clear error if the address is not a KoloCred circle", async () => {
    stellarMocks.readCircle.mockRejectedValue(new NotACircleError());
    mounted = await renderScreen(
      <NavigationProvider initial={[{ name: "join", address: CIRCLE_ADDRESS }]}>
        <Join address={CIRCLE_ADDRESS} />
      </NavigationProvider>,
    );
    await mounted.flush();
    expect(mounted.text()).toContain("This is not a KoloCred circle on this network.");
  });
});
