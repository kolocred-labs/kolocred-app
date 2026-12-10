import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationProvider } from "@/components/Navigation";
import type { CircleState } from "@/lib/circle";
import { CIRCLE_ADDRESS, MEMBER_A, MEMBER_B, MEMBER_C, TEST_CONFIG, makeCircle, makeMemberState, makeSigner } from "./fixtures";
import { renderScreen, type MountedScreen } from "./harness";
import { Contribute } from "@/screens/Contribute";

const stellarMocks = vi.hoisted(() => ({
  readCircle: vi.fn(),
  readPaid: vi.fn(),
  readBalance: vi.fn(),
  contribute: vi.fn(),
  assetCode: vi.fn((_config: unknown, _asset: string) => "XLM"),
  nowSecs: vi.fn(() => 1_700_000_500n),
}));

vi.mock("@/lib/stellar", async () => {
  const actual = await vi.importActual<typeof import("@/lib/stellar")>("@/lib/stellar");
  return {
    ...actual,
    readCircle: stellarMocks.readCircle,
    readPaid: stellarMocks.readPaid,
    readBalance: stellarMocks.readBalance,
    contribute: stellarMocks.contribute,
    assetCode: stellarMocks.assetCode,
    nowSecs: stellarMocks.nowSecs,
  };
});

vi.mock("@/components/MemberSession", () => ({
  useMember: () => ({
    config: TEST_CONFIG,
    session: { status: "ready", signer: makeSigner(MEMBER_B) },
    createAccount: vi.fn(),
    circles: [],
    rememberCircle: vi.fn(),
    forget: vi.fn(),
    creditApi: null,
  }),
  useReadyMember: () => ({
    config: TEST_CONFIG,
    session: { status: "ready", signer: makeSigner(MEMBER_B) },
    signer: makeSigner(MEMBER_B),
    createAccount: vi.fn(),
    circles: [],
    rememberCircle: vi.fn(),
    forget: vi.fn(),
    creditApi: null,
  }),
}));


function activeCircle(startedAt = 1_700_000_000n): CircleState {
  return makeCircle({
    status: "active",
    round: 1,
    startedAt,
    roundSecs: 3_600n,
    graceSecs: 600n,
    joined: new Map([
      [MEMBER_A, makeMemberState()],
      [MEMBER_B, makeMemberState()],
      [MEMBER_C, makeMemberState()],
    ]),
  });
}

describe("Contribute screen", () => {
  let mounted: MountedScreen | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    stellarMocks.readPaid.mockResolvedValue(new Map());
    stellarMocks.readBalance.mockResolvedValue(250_000_000n);
  });

  afterEach(async () => {
    await mounted?.unmount();
    mounted = null;
  });

  async function mountContribute(circle: CircleState, now: bigint) {
    stellarMocks.nowSecs.mockReturnValue(now);
    stellarMocks.readCircle.mockResolvedValue(circle);
    mounted = await renderScreen(
      <NavigationProvider initial={[{ name: "home" }, { name: "contribute", address: CIRCLE_ADDRESS }]}>
        <Contribute address={CIRCLE_ADDRESS} />
      </NavigationProvider>,
    );
    await mounted.flush();
    return mounted;
  }

  it("shows amount, balance and on-time label before due time", async () => {
    const circle = activeCircle(1_700_000_000n);
    const screen = await mountContribute(circle, 1_700_001_000n);
    const text = screen.text();

    expect(text).toContain("Pay round 1");
    expect(text).toContain("10.00 XLM");
    expect(text).toContain("On time:");
    expect(text).toContain("Your balance: 25.00 XLM");
    expect(screen.findButton("Pay 10.00 XLM")?.disabled).toBe(false);
  });

  it("shows the late label during the grace period and still allows paying", async () => {
    const circle = activeCircle(1_700_000_000n);
    // dueAt = 1_700_003_600, closesAt = 1_700_004_200
    const screen = await mountContribute(circle, 1_700_003_800n);
    const text = screen.text();

    expect(text).toContain("Late: the due time has passed.");
    expect(screen.findButton("Pay 10.00 XLM")?.disabled).toBe(false);
  });

  it("shows closed and disables Pay after the late period ends", async () => {
    const circle = activeCircle(1_700_000_000n);
    const screen = await mountContribute(circle, 1_700_004_500n);

    expect(screen.text()).toContain("This round has closed.");
    expect(screen.findButton("Pay 10.00 XLM")?.disabled).toBe(true);
  });

  it("hides the Pay button once the contribution confirms", async () => {
    stellarMocks.contribute.mockImplementation(async (_cfg, _signer, _addr, onState: (s: string) => void) => {
      onState("confirmed");
      return null;
    });
    const circle = activeCircle(1_700_000_000n);
    const screen = await mountContribute(circle, 1_700_001_000n);

    await screen.press("Pay 10.00 XLM");
    expect(stellarMocks.contribute).toHaveBeenCalledTimes(1);
    expect(screen.findButton("Pay 10.00 XLM")).toBeUndefined();
    expect(screen.text()).toContain("Paid. Your contribution is on your record.");
  });
});
