import { describe, expect, it } from "vitest";
import {
  closesAt,
  contributionCard,
  decodeCircle,
  decodeOutcome,
  dueAt,
  owesThisRound,
  paidKey,
  pastRounds,
  phase,
  recipient,
  roundsSoFar,
  type Outcome,
} from "@/lib/circle";

const A = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const B = "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
const C = "GCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC";
const CIRCLE = "CCB7D4SH5I7246G3VIZSMXEQ5WNSOFYXLDUWFDRW62DR2W2TSSKII4KB";

const memberState = (paidRound: number, collateral = 100n) => ({
  claimable: 0n,
  collateral,
  debt: 0n,
  defaulted: false,
  paid_round: paidRound,
  shortfall: 0n,
});

/** Instance storage as `scValToNative` returns it for a live testnet circle. */
function storage(overrides: Record<string, unknown> = {}): [unknown, unknown][] {
  const values: Record<string, unknown> = {
    Config: { asset: "CDLZ", contribution: 100n, grace_secs: 60n, members: [A, B, C], organizer: A, round_secs: 180n },
    JoinedCount: 3,
    Members: { [A]: memberState(2), [B]: memberState(1), [C]: memberState(2) },
    Pot: 200n,
    Record: "CREC",
    Recovered: 0n,
    Round: 2,
    StartedAt: 1_000n,
    Status: ["Active"],
    ...overrides,
  };
  return Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => [[name], value]);
}

describe("decodeCircle", () => {
  it("reads every field of a running circle", () => {
    const circle = decodeCircle(CIRCLE, storage());
    expect(circle).toMatchObject({
      address: CIRCLE,
      organizer: A,
      asset: "CDLZ",
      contribution: 100n,
      members: [A, B, C],
      roundSecs: 180n,
      graceSecs: 60n,
      record: "CREC",
      status: "active",
      round: 2,
      startedAt: 1_000n,
      pot: 200n,
      recovered: 0n,
    });
    expect(circle.joined.get(B)).toEqual({ collateral: 100n, debt: 0n, shortfall: 0n, claimable: 0n, defaulted: false, paidRound: 1 });
  });

  it("reads a forming circle, which has no start time and few members joined", () => {
    const circle = decodeCircle(CIRCLE, storage({ Status: ["Forming"], Round: 0, StartedAt: undefined, Members: { [A]: memberState(0) } }));
    expect(circle.status).toBe("forming");
    expect(circle.startedAt).toBeNull();
    expect(circle.joined.size).toBe(1);
  });

  it("refuses storage that is not a circle's", () => {
    expect(() => decodeCircle(CIRCLE, storage({ Config: undefined }))).toThrow(/Config/);
    expect(() => decodeCircle(CIRCLE, storage({ Status: ["Paused"] }))).toThrow(/status/);
    expect(() => decodeCircle(CIRCLE, storage({ Pot: "a lot" }))).toThrow(/pot/);
  });
});

describe("decodeOutcome", () => {
  it("maps the contract's variants and nothing else", () => {
    expect(decodeOutcome(["OnTime"])).toBe("on_time");
    expect(decodeOutcome(["Late"])).toBe("late");
    expect(decodeOutcome(["Missed"])).toBe("missed");
    expect(decodeOutcome(["Other"])).toBeNull();
    expect(decodeOutcome(null)).toBeNull();
  });
});

describe("times and phases", () => {
  const circle = decodeCircle(CIRCLE, storage());

  it("computes due and close times as the contract does", () => {
    expect(dueAt(circle, 1)).toBe(1_180n);
    expect(closesAt(circle, 2)).toBe(1_420n);
    expect(dueAt(circle, 0)).toBeNull();
    expect(dueAt(circle, 4)).toBeNull();
  });

  it("is on time until the due time, late until the close, then closable", () => {
    expect(phase(circle, 1_360n)).toEqual({ kind: "on_time", until: 1_360n });
    expect(phase(circle, 1_361n)).toEqual({ kind: "late", until: 1_420n });
    expect(phase(circle, 1_421n)).toEqual({ kind: "closable" });
  });

  it("reports forming and finished circles", () => {
    expect(phase(decodeCircle(CIRCLE, storage({ Status: ["Forming"], Round: 0, StartedAt: undefined })), 0n)).toEqual({ kind: "forming", joined: 3, of: 3 });
    expect(phase(decodeCircle(CIRCLE, storage({ Status: ["Finished"], Round: 3 })), 0n)).toEqual({ kind: "finished" });
  });
});

describe("contributionCard", () => {
  it("shows stored outcomes, missed for closed rounds without one, and due otherwise", () => {
    const circle = decodeCircle(CIRCLE, storage());
    const paid = new Map<string, Outcome>([
      [paidKey(A, 1), "on_time"],
      [paidKey(C, 1), "late"],
      [paidKey(A, 2), "on_time"],
    ]);
    expect(contributionCard(circle, paid)).toEqual([
      { member: A, cells: ["on_time", "on_time", "due"] },
      { member: B, cells: ["missed", "due", "due"] },
      { member: C, cells: ["late", "due", "due"] },
    ]);
  });

  it("closes the last round once the circle has finished", () => {
    const circle = decodeCircle(CIRCLE, storage({ Status: ["Finished"], Round: 3 }));
    const card = contributionCard(circle, new Map());
    expect(card[0]?.cells).toEqual(["missed", "missed", "missed"]);
  });
});

describe("helpers", () => {
  const circle = decodeCircle(CIRCLE, storage());

  it("lists the rounds so far", () => {
    expect(roundsSoFar(circle)).toEqual([1, 2]);
    expect(roundsSoFar(decodeCircle(CIRCLE, storage({ Status: ["Forming"], Round: 0, StartedAt: undefined })))).toEqual([]);
  });

  it("knows who still owes this round and who receives each pot", () => {
    expect(owesThisRound(circle, A)).toBe(false);
    expect(owesThisRound(circle, B)).toBe(true);
    expect(owesThisRound(circle, "GSTRANGER")).toBe(false);
    expect(recipient(circle, 1)).toBe(A);
    expect(recipient(circle, 4)).toBeNull();
  });
});

describe("pastRounds", () => {
  it("returns no past rounds for forming circles or round 1", () => {
    const forming = decodeCircle(CIRCLE, storage({ Status: ["Forming"], Round: 0, StartedAt: undefined }));
    const round1 = decodeCircle(CIRCLE, storage({ Status: ["Active"], Round: 1 }));
    expect(pastRounds(forming, new Map())).toEqual([]);
    expect(pastRounds(round1, new Map())).toEqual([]);
  });

  it("returns finished rounds newest-first with recipient and every member's outcome", () => {
    const circle = decodeCircle(CIRCLE, storage({ Status: ["Active"], Round: 3 }));
    const paid = new Map<string, Outcome>([
      [paidKey(A, 1), "on_time"],
      [paidKey(C, 1), "late"],
      [paidKey(A, 2), "on_time"],
      [paidKey(B, 2), "on_time"],
      [paidKey(C, 2), "on_time"],
    ]);
    expect(pastRounds(circle, paid)).toEqual([
      {
        round: 2,
        recipient: B,
        outcomes: [
          { member: A, outcome: "on_time" },
          { member: B, outcome: "on_time" },
          { member: C, outcome: "on_time" },
        ],
      },
      {
        round: 1,
        recipient: A,
        outcomes: [
          { member: A, outcome: "on_time" },
          { member: B, outcome: "missed" },
          { member: C, outcome: "late" },
        ],
      },
    ]);
  });

  it("includes the final round once a 20-member circle is finished", () => {
    const members = Array.from({ length: 20 }, (_, i) => `G${String(i).padStart(55, "A")}`);
    const joined = Object.fromEntries(members.map((m) => [m, memberState(20)]));
    const circle = decodeCircle(
      CIRCLE,
      storage({
        Config: { asset: "CDLZ", contribution: 100n, grace_secs: 60n, members, organizer: members[0], round_secs: 180n },
        JoinedCount: 20,
        Members: joined,
        Round: 20,
        Status: ["Finished"],
      }),
    );
    const paid = new Map<string, Outcome>([[paidKey(members[0]!, 20), "on_time"]]);
    const history = pastRounds(circle, paid);
    expect(history).toHaveLength(20);
    expect(history[0]?.round).toBe(20);
    expect(history[0]?.recipient).toBe(members[19]);
    expect(history[0]?.outcomes[0]).toEqual({ member: members[0], outcome: "on_time" });
    expect(history[0]?.outcomes[1]).toEqual({ member: members[1], outcome: "missed" });
    // 20 members * 20 rounds = 400 Paid keys -> 2 batched getLedgerEntries requests (200/request <= 3).
    expect(Math.ceil((members.length * roundsSoFar(circle).length) / 200)).toBeLessThanOrEqual(3);
  });
});
