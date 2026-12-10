import { describe, expect, it } from "vitest";
import { encodeQr, parseScannedCircle } from "@/lib/qr";
import { shareLink } from "@/lib/saved-circles";

const CIRCLE = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4";

describe("encodeQr", () => {
  it("encodes a bare circle address with valid finder and timing patterns", () => {
    const qr = encodeQr(CIRCLE);
    expect(qr.version).toBeGreaterThanOrEqual(4);
    expect(qr.size).toBe(qr.version * 4 + 17);
    expect(qr.modules).toHaveLength(qr.size);

    // Top-left 7x7 finder border is dark, inner 5x5 ring is light, 3x3 center is dark.
    for (let i = 0; i < 7; i++) {
      expect(qr.modules[0]![i]).toBe(true);
      expect(qr.modules[6]![i]).toBe(true);
      expect(qr.modules[i]![0]).toBe(true);
      expect(qr.modules[i]![6]).toBe(true);
    }
    expect(qr.modules[1]![1]).toBe(false);
    expect(qr.modules[3]![3]).toBe(true);

    // Dark module at (size - 8, 8)
    expect(qr.modules[qr.size - 8]![8]).toBe(true);
  });

  it("encodes a full web share link deterministically", () => {
    const link = shareLink(CIRCLE, "https://kolocred-app.vercel.app/");
    const a = encodeQr(link);
    const b = encodeQr(link);
    expect(a.version).toBe(b.version);
    expect(a.modules).toEqual(b.modules);
  });

  it("rejects empty or oversized payloads cleanly", () => {
    expect(() => encodeQr("")).toThrow(/empty/i);
    expect(() => encodeQr("A".repeat(250))).toThrow(/exceeds/i);
  });
});

describe("parseScannedCircle", () => {
  it("accepts a full KoloCred share link or bare circle contract ID", () => {
    expect(parseScannedCircle(`https://kolocred-app.vercel.app?circle=${CIRCLE}`)).toEqual({ ok: true, address: CIRCLE });
    expect(parseScannedCircle(CIRCLE)).toEqual({ ok: true, address: CIRCLE });
  });

  it("rejects non-KoloCred QR codes without crashing", () => {
    expect(parseScannedCircle("https://example.com/pay?amount=10")).toEqual({ ok: false, reason: "not_a_circle" });
    expect(parseScannedCircle("GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7")).toEqual({ ok: false, reason: "not_a_circle" });
    expect(parseScannedCircle("   ")).toEqual({ ok: false, reason: "empty" });
  });
});
