/**
 * A savings circle as the screens use it, decoded from the circle contract's
 * storage (kolocred-contracts/SPEC.md, "circle" storage), and the rules the
 * screens derive from it: due times, the round's phase and the contribution
 * card. Plain values only; lib/stellar.ts does the network reads.
 */

export type CircleStatus = "forming" | "active" | "finished";
export type Outcome = "on_time" | "late" | "missed";

/** One member's money in the circle, once they have joined. */
export interface MemberState {
  collateral: bigint;
  debt: bigint;
  shortfall: bigint;
  claimable: bigint;
  defaulted: boolean;
  /** The last round this member paid; 0 before the first payment. */
  paidRound: number;
}

export interface CircleState {
  address: string;
  organizer: string;
  /** The Stellar Asset Contract the circle saves in. */
  asset: string;
  contribution: bigint;
  /** Members in payout order: member `i` receives the pot of round `i + 1`. */
  members: string[];
  roundSecs: bigint;
  graceSecs: bigint;
  /** The record contract the circle writes to. */
  record: string;
  status: CircleStatus;
  /** The open round, from 1; 0 before the circle starts. */
  round: number;
  startedAt: bigint | null;
  pot: bigint;
  recovered: bigint;
  /** Members who have joined, with their money in the circle. */
  joined: Map<string, MemberState>;
}

type Native = unknown;

function field(map: Native, name: string): Native {
  if (typeof map !== "object" || map === null || !(name in map)) throw new Error(`circle storage: missing ${name}`);
  return (map as Record<string, Native>)[name];
}

function big(value: Native, name: string): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isInteger(value)) return BigInt(value);
  throw new Error(`circle storage: ${name} is not an integer`);
}

function num(value: Native, name: string): number {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "bigint") return Number(value);
  throw new Error(`circle storage: ${name} is not an integer`);
}

function str(value: Native, name: string): string {
  if (typeof value !== "string") throw new Error(`circle storage: ${name} is not an address`);
  return value;
}

/** A unit enum variant decodes to `["Name"]`. */
function variant(value: Native): string | null {
  return Array.isArray(value) && typeof value[0] === "string" ? value[0] : null;
}

const STATUSES: Record<string, CircleStatus> = { Forming: "forming", Active: "active", Finished: "finished" };
const OUTCOMES: Record<string, Outcome> = { OnTime: "on_time", Late: "late", Missed: "missed" };

/** An `Outcome` as stored by the contracts (`["OnTime"]`), or `null`. */
export function decodeOutcome(value: Native): Outcome | null {
  const name = variant(value);
  return name ? (OUTCOMES[name] ?? null) : null;
}

function decodeMemberState(value: Native): MemberState {
  return {
    collateral: big(field(value, "collateral"), "collateral"),
    debt: big(field(value, "debt"), "debt"),
    shortfall: big(field(value, "shortfall"), "shortfall"),
    claimable: big(field(value, "claimable"), "claimable"),
    defaulted: field(value, "defaulted") === true,
    paidRound: num(field(value, "paid_round"), "paid_round"),
  };
}

/**
 * Builds the circle from its instance storage, given as `[key, value]` pairs
 * already converted with `scValToNative` (keys look like `["Config"]`).
 */
export function decodeCircle(address: string, entries: [Native, Native][]): CircleState {
  const values = new Map<string, Native>();
  for (const [key, value] of entries) {
    const name = variant(key);
    if (name) values.set(name, value);
  }
  const get = (name: string): Native => {
    if (!values.has(name)) throw new Error(`circle storage: missing ${name}`);
    return values.get(name);
  };

  const config = get("Config");
  const status = STATUSES[variant(get("Status")) ?? ""];
  if (!status) throw new Error("circle storage: unknown status");
  const members = field(config, "members");
  if (!Array.isArray(members)) throw new Error("circle storage: members is not a list");

  const joined = new Map<string, MemberState>();
  const state = get("Members");
  if (typeof state === "object" && state !== null) {
    for (const [member, value] of Object.entries(state as Record<string, Native>)) joined.set(member, decodeMemberState(value));
  }

  return {
    address,
    organizer: str(field(config, "organizer"), "organizer"),
    asset: str(field(config, "asset"), "asset"),
    contribution: big(field(config, "contribution"), "contribution"),
    members: members.map((member, index) => str(member, `member ${String(index)}`)),
    roundSecs: big(field(config, "round_secs"), "round_secs"),
    graceSecs: big(field(config, "grace_secs"), "grace_secs"),
    record: str(get("Record"), "record"),
    status,
    round: num(get("Round"), "round"),
    startedAt: values.has("StartedAt") ? big(values.get("StartedAt"), "started_at") : null,
    pot: big(get("Pot"), "pot"),
    recovered: big(get("Recovered"), "recovered"),
    joined,
  };
}

/** When `round` is due (on time until then), in seconds since the epoch. */
export function dueAt(circle: CircleState, round: number): bigint | null {
  if (circle.startedAt === null || round < 1 || round > circle.members.length) return null;
  return circle.startedAt + BigInt(round) * circle.roundSecs;
}

/** When `round` stops taking contributions (late until then). */
export function closesAt(circle: CircleState, round: number): bigint | null {
  const due = dueAt(circle, round);
  return due === null ? null : due + circle.graceSecs;
}

/** Where the open round is at time `now` (seconds), which decides what the screens offer. */
export type Phase =
  | { kind: "forming"; joined: number; of: number }
  | { kind: "on_time"; until: bigint }
  | { kind: "late"; until: bigint }
  | { kind: "closable" }
  | { kind: "finished" };

export function phase(circle: CircleState, now: bigint): Phase {
  if (circle.status === "forming") return { kind: "forming", joined: circle.joined.size, of: circle.members.length };
  if (circle.status === "finished") return { kind: "finished" };
  const due = dueAt(circle, circle.round);
  const closes = closesAt(circle, circle.round);
  if (due === null || closes === null) return { kind: "closable" };
  if (now <= due) return { kind: "on_time", until: due };
  if (now <= closes) return { kind: "late", until: closes };
  return { kind: "closable" };
}

/** The rounds whose outcome may be stored: 1 up to the open (or last) round. */
export function roundsSoFar(circle: CircleState): number[] {
  const last = circle.status === "forming" ? 0 : Math.min(circle.round, circle.members.length);
  return Array.from({ length: last }, (_, index) => index + 1);
}

/** The key `paid` outcomes are looked up by. */
export const paidKey = (member: string, round: number): string => `${member}:${String(round)}`;

/** One box on the contribution card. `due` is open or still to come. */
export type Cell = Outcome | "due";

/**
 * The contribution card: for each member in payout order, one cell per
 * round. Mirrors the contract's `paid` view: a stored outcome, else missed
 * once the round is closed, else still due.
 */
export function contributionCard(circle: CircleState, paid: ReadonlyMap<string, Outcome>): { member: string; cells: Cell[] }[] {
  const rounds = circle.members.length;
  return circle.members.map((member) => ({
    member,
    cells: Array.from({ length: rounds }, (_, index): Cell => {
      const round = index + 1;
      const stored = paid.get(paidKey(member, round));
      if (stored) return stored;
      const closed = round < circle.round || (round === circle.round && circle.status === "finished");
      return closed && circle.joined.has(member) ? "missed" : "due";
    }),
  }));
}

/** Whether `member` still has to pay the open round. */
export function owesThisRound(circle: CircleState, member: string): boolean {
  const state = circle.joined.get(member);
  return circle.status === "active" && state !== undefined && state.paidRound < circle.round;
}

/** Who receives the pot of `round`. */
export function recipient(circle: CircleState, round: number): string | null {
  return circle.members[round - 1] ?? null;
}

/** One finished round's pot recipient and every member's outcome. */
export interface PastRound {
  round: number;
  recipient: string;
  outcomes: { member: string; outcome: Outcome }[];
}

/**
 * Finished rounds in reverse chronological order (most recent first):
 * who received each pot and each member's outcome (`on_time`, `late`, or `missed`).
 */
export function pastRounds(circle: CircleState, paid: ReadonlyMap<string, Outcome>): PastRound[] {
  if (circle.status === "forming") return [];
  const lastFinished = circle.status === "finished" ? Math.min(circle.round, circle.members.length) : Math.max(0, circle.round - 1);
  const history: PastRound[] = [];
  for (let round = lastFinished; round >= 1; round -= 1) {
    const potRecipient = recipient(circle, round);
    if (!potRecipient) continue;
    history.push({
      round,
      recipient: potRecipient,
      outcomes: circle.members.map((member) => ({
        member,
        outcome: paid.get(paidKey(member, round)) ?? "missed",
      })),
    });
  }
  return history;
}
