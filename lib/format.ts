/**
 * Formatting and parsing for amounts and addresses shown to members.
 *
 * Amounts are always `bigint` in the asset's smallest unit (7 decimals for
 * Stellar assets) and never pass through floating point. See docs/SCREENS.md
 * ("Shared behaviour").
 */

export const STELLAR_DECIMALS = 7;

const groupThousands = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/**
 * Formats an amount in smallest units, e.g. `125000000n` -> `"12.50 USDC"`.
 * Shows at least two decimals and drops trailing zeros beyond them.
 */
export function formatAmount(amount: bigint, code?: string, decimals: number = STELLAR_DECIMALS): string {
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  const scale = 10n ** BigInt(decimals);
  const whole = groupThousands((abs / scale).toString());
  let fraction = (abs % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  if (fraction.length < 2) fraction = fraction.padEnd(Math.min(2, decimals), "0");
  const number = `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
  return code ? `${number} ${code}` : number;
}

/**
 * Parses what a member typed into smallest units: `"12.5"` -> `125000000n`.
 * Accepts digits with at most one decimal point (a comma is read as the
 * decimal point, as many phones in the audience type it) and at most
 * `decimals` fraction digits. Returns `null` for anything else, including
 * negatives, thousands separators and empty input.
 */
export function parseAmount(input: string, decimals: number = STELLAR_DECIMALS): bigint | null {
  const text = input.trim().replace(",", ".");
  const match = /^(\d+)(?:\.(\d*))?$/.exec(text) ?? /^()\.(\d+)$/.exec(text);
  if (!match) return null;
  const whole = match[1] || "0";
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) return null;
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, "0") || "0");
}

/**
 * A Stellar address in groups of four, for reading it aloud or comparing it
 * with another member's phone: `"GBRP YHIL 2CI3 …"`. Anything that is not a
 * 56-character G or C address is returned unchanged.
 */
export function groupAddress(address: string): string {
  if (!/^[GC][A-Z2-7]{55}$/.test(address)) return address;
  return address.match(/.{1,4}/g)?.join(" ") ?? address;
}

/** Shortened address for lists: `GABC…WXYZ`. */
export function shortAddress(address: string): string {
  if (!/^[GC][A-Z2-7]{55}$/.test(address)) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/**
 * Formats an amount for screen readers (TalkBack / VoiceOver) with its asset
 * code, dropping redundant `.00` on whole numbers so `500000000n` reads as
 * `"50 XLM"` while `125000000n` reads as `"12.50 USDC"`.
 */
export function formatAccessibleAmount(amount: bigint, code: string, decimals: number = STELLAR_DECIMALS): string {
  const formatted = formatAmount(amount, undefined, decimals);
  const spoken = formatted.endsWith(".00") ? formatted.slice(0, -3) : formatted;
  return `${spoken} ${code}`;
}
