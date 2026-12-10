import { describe, expect, it, vi } from "vitest";
import type { CircleState, MemberState } from "@/lib/circle";
import {
  DAY_SECS,
  HOUR_SECS,
  computeCircleReminders,
  loadReminderPreference,
  planReminders,
  saveReminderPreference,
  syncReminders,
  type ReminderBackend,
  type ScheduledReminder,
} from "@/lib/reminders";
import type { TextStore } from "@/lib/saved-circles";

const MEMBER = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const OTHER = "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB2X3";

function memberState(paidRound: number): MemberState {
  return {
    collateral: 100_000_000n,
    debt: 0n,
    shortfall: 0n,
    claimable: 0n,
    defaulted: false,
    paidRound,
  };
}

function makeCircle(overrides: Partial<CircleState> = {}): CircleState {
  const joined = new Map<string, MemberState>([
    [MEMBER, memberState(0)],
    [OTHER, memberState(0)],
  ]);
  return {
    address: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
    organizer: MEMBER,
    asset: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    contribution: 100_000_000n,
    members: [MEMBER, OTHER],
    roundSecs: 7n * DAY_SECS,
    graceSecs: DAY_SECS,
    record: "CRECORDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    status: "active",
    round: 1,
    startedAt: 1_700_000_000n,
    pot: 0n,
    recovered: 0n,
    joined,
    ...overrides,
  };
}

function memoryStore(): TextStore {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
  };
}

describe("payment reminder scheduling", () => {
  it("schedules 24h and 1h reminders before dueAt for an active unpaid round", () => {
    const circle = makeCircle();
    const due = (circle.startedAt ?? 0n) + circle.roundSecs;
    const now = (circle.startedAt ?? 0n) + HOUR_SECS;

    const reminders = computeCircleReminders(circle, MEMBER, "Market Ajo", now);
    expect(reminders).toHaveLength(2);
    expect(reminders[0]?.kind).toBe("day_before");
    expect(reminders[0]?.fireAtSecs).toBe(due - DAY_SECS);
    expect(reminders[1]?.kind).toBe("hour_before");
    expect(reminders[1]?.fireAtSecs).toBe(due - HOUR_SECS);
  });

  it("schedules no reminders when the member has already paid the open round", () => {
    const joined = new Map<string, MemberState>([
      [MEMBER, memberState(1)],
      [OTHER, memberState(0)],
    ]);
    const circle = makeCircle({ joined });
    expect(computeCircleReminders(circle, MEMBER, "Market Ajo", 1_700_001_000n)).toEqual([]);
  });

  it("schedules no reminders for rounds shorter than an hour (testnet circles)", () => {
    const circle = makeCircle({ roundSecs: 300n, graceSecs: 120n });
    expect(computeCircleReminders(circle, MEMBER, "Fast Testnet", 1_700_000_010n)).toEqual([]);
  });

  it("schedules no reminders when dueAt has already passed", () => {
    const circle = makeCircle();
    const due = (circle.startedAt ?? 0n) + circle.roundSecs;
    expect(computeCircleReminders(circle, MEMBER, "Market Ajo", due + 10n)).toEqual([]);
  });

  it("schedules only the 1h reminder when less than 24h but more than 1h remains", () => {
    const circle = makeCircle();
    const due = (circle.startedAt ?? 0n) + circle.roundSecs;
    const now = due - 2n * HOUR_SECS;

    const reminders = computeCircleReminders(circle, MEMBER, "Market Ajo", now);
    expect(reminders).toHaveLength(1);
    expect(reminders[0]?.kind).toBe("hour_before");
    expect(reminders[0]?.fireAtSecs).toBe(due - HOUR_SECS);
  });

  it("ignores forming and finished circles and sorts multi-circle reminders chronologically", () => {
    const forming = makeCircle({ status: "forming", startedAt: null, round: 0 });
    const finished = makeCircle({ status: "finished", round: 2 });
    const c1 = makeCircle({ address: "C1", roundSecs: 3n * DAY_SECS });
    const c2 = makeCircle({ address: "C2", roundSecs: 2n * DAY_SECS });

    const planned = planReminders(
      [
        { circle: forming, name: "Forming" },
        { circle: finished, name: "Finished" },
        { circle: c1, name: "Three-day" },
        { circle: c2, name: "Two-day" },
      ],
      MEMBER,
      1_700_000_100n,
    );

    expect(planned).toHaveLength(4);
    for (let i = 1; i < planned.length; i += 1) {
      expect((planned[i]?.fireAtSecs ?? 0n) >= (planned[i - 1]?.fireAtSecs ?? 0n)).toBe(true);
    }
  });
});

describe("reminder preference and backend sync", () => {
  it("persists preference and respects declined state without scheduling", async () => {
    const store = memoryStore();
    expect(await loadReminderPreference(store)).toBe("unset");

    await saveReminderPreference(store, "declined");
    expect(await loadReminderPreference(store)).toBe("declined");

    const scheduled: ScheduledReminder[] = [];
    const backend: ReminderBackend = {
      cancelAll: vi.fn(async () => {
        scheduled.length = 0;
      }),
      schedule: vi.fn(async (item) => {
        scheduled.push(item);
      }),
    };

    const circle = makeCircle();
    const declinedRes = await syncReminders(backend, "declined", [{ circle, name: "Market Ajo" }], MEMBER, 1_700_001_000n);
    expect(declinedRes).toEqual([]);
    expect(backend.cancelAll).toHaveBeenCalledTimes(1);
    expect(backend.schedule).not.toHaveBeenCalled();

    await saveReminderPreference(store, "enabled");
    const enabledRes = await syncReminders(backend, "enabled", [{ circle, name: "Market Ajo" }], MEMBER, 1_700_001_000n);
    expect(enabledRes).toHaveLength(2);
    expect(scheduled).toHaveLength(2);
  });
});
