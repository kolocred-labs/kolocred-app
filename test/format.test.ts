import { describe, expect, it } from "vitest";
import { formatAmount, groupAddress, parseAmount, shortAddress } from "@/lib/format";

const ADDRESS = "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H";

describe("formatAmount", () => {
  it("shows balances and prices with two decimals and the asset code", () => {
    expect(formatAmount(425_000_000n, "USDC")).toBe("42.50 USDC");
    expect(formatAmount(0n, "USDC")).toBe("0.00 USDC");
  });

  it("keeps every significant digit and groups thousands", () => {
    expect(formatAmount(1n, "USDC")).toBe("0.0000001 USDC");
    expect(formatAmount(12_345_670_000_000n)).toBe("1,234,567.00");
    expect(formatAmount(-25_000_000n)).toBe("-2.50");
  });
});

describe("parseAmount", () => {
  it("reads whole and decimal amounts exactly", () => {
    expect(parseAmount("12.5")).toBe(125_000_000n);
    expect(parseAmount("20")).toBe(200_000_000n);
    expect(parseAmount(".25")).toBe(2_500_000n);
    expect(parseAmount("3.")).toBe(30_000_000n);
    expect(parseAmount("0.0000001")).toBe(1n);
  });

  it("accepts a comma as the decimal point and ignores surrounding spaces", () => {
    expect(parseAmount(" 7,50 ")).toBe(75_000_000n);
  });

  it("refuses what is not an amount", () => {
    for (const bad of ["", " ", "-5", "1,000.50", "1.2.3", "abc", "5 USDC", "0.00000001", "1e3"]) {
      expect(parseAmount(bad), bad).toBeNull();
    }
  });

  it("round-trips with formatAmount", () => {
    for (const value of [1n, 99n, 125_000_000n, 10_000_000_000_001n]) {
      expect(parseAmount(formatAmount(value).replace(/,/g, ""))).toBe(value);
    }
  });
});

describe("groupAddress", () => {
  it("splits an address into groups of four", () => {
    expect(groupAddress(ADDRESS)).toBe("GBRP YHIL 2CI3 FNQ4 BXLF MNDL FJUN PU2H Y3ZM FSHO NUCE OASW 7QC7 OX2H");
  });

  it("leaves anything else unchanged", () => {
    expect(groupAddress("hello")).toBe("hello");
  });
});

describe("shortAddress", () => {
  it("keeps the first and last four characters", () => {
    expect(shortAddress(ADDRESS)).toBe("GBRP…OX2H");
    expect(shortAddress("nope")).toBe("nope");
  });
});
