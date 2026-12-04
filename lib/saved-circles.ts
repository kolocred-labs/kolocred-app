/**
 * The circles this phone knows about (docs/DECISIONS.md, "Circles are found
 * from the phone's own list"): each circle's address and the name the
 * member gave it. Nothing here is secret; the name never leaves the phone.
 * Storage is injected so the rules are tested without a phone.
 */

export interface SavedCircle {
  address: string;
  name: string;
  /** When it was added, in milliseconds since the epoch; newest first in lists. */
  addedAt: number;
}

/** A string store such as AsyncStorage. */
export interface TextStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const KEY = "kolocred.circles.v1";
const CONTRACT_ID = /^C[A-Z2-7]{55}$/;
export const MAX_NAME_LENGTH = 40;

/** Trims a circle name to one line of at most `MAX_NAME_LENGTH` characters. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
}

function isSaved(value: unknown): value is SavedCircle {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.address === "string" && CONTRACT_ID.test(item.address) && typeof item.name === "string" && typeof item.addedAt === "number";
}

/** The saved circles, newest first. A damaged list reads as empty rather than crashing. */
export async function listCircles(store: TextStore): Promise<SavedCircle[]> {
  const text = await store.getItem(KEY);
  if (!text) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(isSaved).sort((a, b) => b.addedAt - a.addedAt);
}

/**
 * Adds a circle, or renames it if it is already saved (keeping when it was
 * added). An empty name keeps the old one.
 */
export async function saveCircle(store: TextStore, address: string, name: string, now: number = Date.now()): Promise<SavedCircle[]> {
  if (!CONTRACT_ID.test(address)) throw new Error("Not a circle address");
  const circles = await listCircles(store);
  const clean = cleanName(name);
  const existing = circles.find((circle) => circle.address === address);
  const next = existing
    ? circles.map((circle) => (circle.address === address ? { ...circle, name: clean || circle.name } : circle))
    : [{ address, name: clean, addedAt: now }, ...circles];
  await store.setItem(KEY, JSON.stringify(next));
  return next;
}

export async function forgetCircle(store: TextStore, address: string): Promise<SavedCircle[]> {
  const next = (await listCircles(store)).filter((circle) => circle.address !== address);
  await store.setItem(KEY, JSON.stringify(next));
  return next;
}

/**
 * The circle address in a share link (`…?circle=C…`) or in pasted text,
 * or `null` when there is none.
 */
export function circleFromLink(text: string): string | null {
  const trimmed = text.trim();
  if (CONTRACT_ID.test(trimmed)) return trimmed;
  const match = /[?&]circle=(C[A-Z2-7]{55})(?:[&#]|$)/.exec(trimmed);
  return match?.[1] ?? null;
}

/** The share link for `circle`: the web preview's address when known, else the address alone. */
export function shareLink(circle: string, webUrl: string | undefined): string {
  if (!webUrl) return circle;
  const base = webUrl.replace(/[?#].*$/, "");
  return `${base}?circle=${circle}`;
}
