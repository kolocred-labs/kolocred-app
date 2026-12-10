/**
 * Local-only payment reminders (docs/DECISIONS.md, docs/SCREENS.md).
 *
 * Pure scheduling logic derives reminder timestamps from each saved circle's
 * on-chain state (`dueAt` and `owesThisRound`): 24 hours and 1 hour before the
 * due time. Rounds shorter than 1 hour (such as short testnet circles) get no
 * reminder. No server and no push tokens are ever used.
 */
import { dueAt, owesThisRound, type CircleState } from "@/lib/circle";
import type { TextStore } from "@/lib/saved-circles";

export const HOUR_SECS = 3_600n;
export const DAY_SECS = 86_400n;
/** Rounds shorter than an hour (e.g. 5-minute testnet circles) do not schedule reminders. */
export const MIN_ROUND_SECS_FOR_REMINDER = HOUR_SECS;

const PREF_KEY = "kolocred.reminders.pref.v1";

export type ReminderPreference = "unset" | "enabled" | "declined";
export type ReminderKind = "day_before" | "hour_before";

export interface ScheduledReminder {
  id: string;
  circleAddress: string;
  circleName: string;
  round: number;
  kind: ReminderKind;
  fireAtSecs: bigint;
  dueAtSecs: bigint;
}

export interface CircleReminderInput {
  circle: CircleState;
  name: string;
}

/**
 * Pure function: computes local reminder times for one circle at `nowSecs`.
 * Returns an empty list if the circle is not active, the member already paid
 * or is not a joined member, the round is shorter than 1 hour, or all reminder
 * times have already passed.
 */
export function computeCircleReminders(
  circle: CircleState,
  member: string,
  circleName: string,
  nowSecs: bigint,
): ScheduledReminder[] {
  if (circle.status !== "active") return [];
  if (!owesThisRound(circle, member)) return [];
  if (circle.roundSecs < MIN_ROUND_SECS_FOR_REMINDER) return [];
  const due = dueAt(circle, circle.round);
  if (due === null || due <= nowSecs) return [];

  const reminders: ScheduledReminder[] = [];
  const dayFire = due - DAY_SECS;
  if (circle.roundSecs >= DAY_SECS && dayFire > nowSecs) {
    reminders.push({
      id: `${circle.address}:${String(circle.round)}:day_before`,
      circleAddress: circle.address,
      circleName,
      round: circle.round,
      kind: "day_before",
      fireAtSecs: dayFire,
      dueAtSecs: due,
    });
  }
  const hourFire = due - HOUR_SECS;
  if (hourFire > nowSecs) {
    reminders.push({
      id: `${circle.address}:${String(circle.round)}:hour_before`,
      circleAddress: circle.address,
      circleName,
      round: circle.round,
      kind: "hour_before",
      fireAtSecs: hourFire,
      dueAtSecs: due,
    });
  }
  return reminders;
}

/** Plans and chronologically sorts reminders across all saved circles. */
export function planReminders(
  inputs: readonly CircleReminderInput[],
  member: string,
  nowSecs: bigint,
): ScheduledReminder[] {
  const all: ScheduledReminder[] = [];
  for (const item of inputs) {
    all.push(...computeCircleReminders(item.circle, member, item.name, nowSecs));
  }
  all.sort((a, b) => (a.fireAtSecs < b.fireAtSecs ? -1 : a.fireAtSecs > b.fireAtSecs ? 1 : a.id.localeCompare(b.id)));
  return all;
}

/** Persists the member's local reminder preference (`unset`, `enabled`, or `declined`). */
export async function loadReminderPreference(store: TextStore): Promise<ReminderPreference> {
  const raw = await store.getItem(PREF_KEY);
  if (raw === "enabled" || raw === "declined" || raw === "unset") return raw;
  return "unset";
}

export async function saveReminderPreference(store: TextStore, pref: ReminderPreference): Promise<ReminderPreference> {
  await store.setItem(PREF_KEY, pref);
  return pref;
}

/** Platform adapter that cancels and schedules local-only reminders. */
export interface ReminderBackend {
  cancelAll(): Promise<void>;
  schedule(reminder: ScheduledReminder): Promise<void>;
}

/**
 * Reconciles the local notification schedule with the member's preference and
 * current circle states. Always cancels stale reminders first; when preference
 * is not `"enabled"`, schedules nothing.
 */
export async function syncReminders(
  backend: ReminderBackend,
  pref: ReminderPreference,
  inputs: readonly CircleReminderInput[],
  member: string,
  nowSecs: bigint,
): Promise<ScheduledReminder[]> {
  await backend.cancelAll();
  if (pref !== "enabled") return [];
  const planned = planReminders(inputs, member, nowSecs);
  for (const item of planned) {
    await backend.schedule(item);
  }
  return planned;
}

/**
 * Zero-dependency in-process timer backend (fires Web Notification API when
 * permitted on web, or no-ops cleanly when unavailable).
 */
export function createLocalReminderBackend(
  formatMessage: (reminder: ScheduledReminder) => { title: string; body: string },
): ReminderBackend {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const MAX_TIMEOUT_MS = 2_147_483_647;
  return {
    async cancelAll() {
      while (timers.length > 0) {
        const handle = timers.pop();
        if (handle !== undefined) clearTimeout(handle);
      }
    },
    async schedule(reminder) {
      const delayMs = Number(reminder.fireAtSecs) * 1000 - Date.now();
      if (delayMs <= 0 || delayMs > MAX_TIMEOUT_MS) return;
      const handle = setTimeout(() => {
        const Notif = (globalThis as { Notification?: { permission?: string; new (title: string, opts?: { body?: string }): unknown } }).Notification;
        if (Notif && Notif.permission === "granted") {
          const { title, body } = formatMessage(reminder);
          new Notif(title, { body });
        }
      }, delayMs);
      timers.push(handle);
    },
  };
}
