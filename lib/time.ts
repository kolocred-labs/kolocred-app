/**
 * Times and durations as members read them (docs/SCREENS.md, "Times"): the
 * phone's time zone, with how long until or since.
 */
import messages from "@/messages/en.json";

const t = messages.time;

/** "3 days", "5 h", "12 min" or "40 s" for a span in seconds; rounded down. */
export function span(seconds: bigint): string {
  const s = seconds < 0n ? -seconds : seconds;
  if (s >= 86_400n) return t.days.replace("{n}", String(s / 86_400n));
  if (s >= 3_600n) return t.hours.replace("{n}", String(s / 3_600n));
  if (s >= 60n) return t.minutes.replace("{n}", String(s / 60n));
  return t.seconds.replace("{n}", String(s));
}

/** "in 2 days" or "5 min ago", relative to `now`. */
export function relative(at: bigint, now: bigint): string {
  return at >= now ? t.in.replace("{span}", span(at - now)) : t.ago.replace("{span}", span(now - at));
}

/** "Fri 14:05 (in 2 days)" in the phone's time zone. */
export function when(at: bigint, now: bigint, locale?: string): string {
  const date = new Date(Number(at) * 1000);
  const text = date.toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return `${text} (${relative(at, now)})`;
}

/** A length of time chosen on Create circle, in seconds. */
export type TimeUnit = "minutes" | "hours" | "days";
const UNIT_SECONDS: Record<TimeUnit, bigint> = { minutes: 60n, hours: 3_600n, days: 86_400n };

/** Seconds for `amount` of `unit`; `null` unless `amount` is a positive whole number. */
export function toSeconds(amount: string, unit: TimeUnit): bigint | null {
  const trimmed = amount.trim();
  if (!/^\d{1,6}$/.test(trimmed)) return null;
  const value = BigInt(trimmed);
  return value > 0n ? value * UNIT_SECONDS[unit] : null;
}

/** A date for lists: "5 Dec 2026". */
export function day(iso: string, locale?: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}
