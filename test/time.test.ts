import { describe, expect, it } from "vitest";
import { day, relative, span, toSeconds, when } from "@/lib/time";

describe("span and relative", () => {
  it("uses the largest whole unit", () => {
    expect(span(40n)).toBe("40 s");
    expect(span(125n)).toBe("2 min");
    expect(span(7_300n)).toBe("2 h");
    expect(span(200_000n)).toBe("2 days");
    expect(span(-125n)).toBe("2 min");
  });

  it("says in or ago", () => {
    expect(relative(1_180n, 1_000n)).toBe("in 3 min");
    expect(relative(1_000n, 1_180n)).toBe("3 min ago");
  });

  it("adds the relative time to a date", () => {
    expect(when(1_800_000_000n, 1_799_999_000n, "en-GB")).toMatch(/\(in 16 min\)$/);
  });
});

describe("toSeconds", () => {
  it("converts positive whole numbers only", () => {
    expect(toSeconds("3", "minutes")).toBe(180n);
    expect(toSeconds(" 2 ", "hours")).toBe(7_200n);
    expect(toSeconds("7", "days")).toBe(604_800n);
    expect(toSeconds("0", "days")).toBeNull();
    expect(toSeconds("1.5", "days")).toBeNull();
    expect(toSeconds("", "days")).toBeNull();
    expect(toSeconds("-1", "days")).toBeNull();
  });
});

describe("day", () => {
  it("formats a date and leaves anything unreadable as it is", () => {
    expect(day("2027-06-01T00:00:00Z", "en-GB")).toMatch(/2027/);
    expect(day("soon")).toBe("soon");
  });
});
