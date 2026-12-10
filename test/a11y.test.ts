import { describe, expect, it } from "vitest";
import { formatAccessibleAmount } from "@/lib/format";
import { minTouch } from "@/lib/theme";

describe("accessibility helpers and touch-target invariants", () => {
  it("enforces at least a 48 dp minimum touch target across controls", () => {
    expect(minTouch).toBeGreaterThanOrEqual(48);
  });

  it("formats whole amounts cleanly for screen readers with their asset code", () => {
    expect(formatAccessibleAmount(500_000_000n, "XLM")).toBe("50 XLM");
    expect(formatAccessibleAmount(0n, "USDC")).toBe("0 USDC");
    expect(formatAccessibleAmount(10_000_000_000n, "XLM")).toBe("1,000 XLM");
  });

  it("preserves fractional digits and custom decimals in spoken amounts", () => {
    expect(formatAccessibleAmount(125_000_000n, "USDC")).toBe("12.50 USDC");
    expect(formatAccessibleAmount(123_456_789n, "XLM")).toBe("12.3456789 XLM");
    expect(formatAccessibleAmount(250_000n, "USDC", 6)).toBe("0.25 USDC");
    expect(formatAccessibleAmount(-500_000_000n, "XLM")).toBe("-50 XLM");
  });
});
