import { describe, expect, it } from "vitest";
import { contractErrorCode, contractErrorMessage } from "@/lib/errors";

describe("contractErrorMessage", () => {
  it("explains the circle errors a member's own actions can cause", () => {
    expect(contractErrorMessage("circle", 2)).toMatch(/Ask the organizer to invite/);
    expect(contractErrorMessage("circle", 8)).toMatch(/already paid for this round/);
    expect(contractErrorMessage("circle", 9)).toMatch(/taken from your collateral/);
    expect(contractErrorMessage("circle", 12)).toMatch(/last round is closed/);
  });

  it("covers every code in the SCREENS.md tables", () => {
    for (const code of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) {
      expect(contractErrorMessage("circle", code)).not.toMatch(/Something went wrong/);
    }
    for (const code of [1, 2, 3, 4, 5]) {
      expect(contractErrorMessage("factory", code)).not.toMatch(/Something went wrong/);
    }
  });

  it("reads the same code differently per contract", () => {
    expect(contractErrorMessage("factory", 2)).toMatch(/at most 20 members/);
    expect(contractErrorMessage("circle", 2)).toMatch(/not on this circle's member list/);
  });

  it("falls back with the code for errors a member cannot cause", () => {
    expect(contractErrorMessage("circle", 1)).toBe(
      "Something went wrong (error 1). Try again; if it keeps happening, tell the circle's organizer.",
    );
    expect(contractErrorMessage("factory", 6)).toMatch(/error 6/);
    expect(contractErrorMessage("circle", -1)).toMatch(/error -1/);
  });
});

describe("contractErrorCode", () => {
  it("reads the code from a Soroban contract error", () => {
    expect(contractErrorCode("HostError: Error(Contract, #9)")).toBe(9);
  });

  it("returns null for other failures", () => {
    expect(contractErrorCode("HostError: Error(Auth, InvalidAction)")).toBeNull();
  });
});
