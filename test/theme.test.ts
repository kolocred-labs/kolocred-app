import { describe, expect, it } from "vitest";
import { paletteFor, palettes, statusStyle } from "@/lib/theme";

// WCAG 2.2 relative luminance and contrast ratio.
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe("palettes", () => {
  for (const [name, p] of Object.entries(palettes)) {
    it(`${name}: every text colour passes WCAG AA on both backgrounds`, () => {
      for (const fg of [p.ink, p.muted, p.indigo, p.green, p.ochre, p.red]) {
        for (const bg of [p.paper, p.card]) {
          expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    it(`${name}: text passes WCAG AA on indigo and on the primary button`, () => {
      expect(contrast(p.onIndigo, p.indigo)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.onButton, p.button)).toBeGreaterThanOrEqual(4.5);
    });

    it(`${name}: the primary button stands out from both backgrounds (3:1)`, () => {
      for (const bg of [p.paper, p.card]) {
        expect(contrast(p.button, bg), `${p.button} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it("follows the phone's scheme and defaults to light", () => {
    expect(paletteFor("dark")).toBe(palettes.dark);
    expect(paletteFor("light")).toBe(palettes.light);
    expect(paletteFor(null)).toBe(palettes.light);
    expect(paletteFor(undefined)).toBe(palettes.light);
  });
});

describe("statusStyle", () => {
  it("gives every paid or missed status its own mark, so colour is never the only cue", () => {
    const p = palettes.light;
    expect(statusStyle("on_time", p)).toEqual({ color: p.green, icon: "tick" });
    expect(statusStyle("late", p)).toEqual({ color: p.ochre, icon: "clock" });
    expect(statusStyle("missed", p)).toEqual({ color: p.red, icon: "cross" });
    expect(statusStyle("due", p)).toEqual({ color: p.muted, icon: null });
  });
});
