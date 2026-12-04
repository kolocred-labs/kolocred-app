/**
 * Plain-language messages for contract errors, from the tables in
 * docs/SCREENS.md ("Contract error messages"). Codes are the `CircleError` and
 * `FactoryError` codes in kolocred-contracts/SPEC.md and never change once
 * tagged.
 */
import messages from "@/messages/en.json";

export type ErrorSource = "circle" | "factory";

const tables: Readonly<Record<ErrorSource, Readonly<Record<string, string>>>> = messages.errors;

/** The message a member sees for contract error `code` from `source`. */
export function contractErrorMessage(source: ErrorSource, code: number): string {
  const known = Number.isInteger(code) && code > 0 ? tables[source][String(code)] : undefined;
  return known ?? messages.errors.fallback.replace("{code}", String(code));
}

/**
 * Finds the contract error code in a failed simulation or transaction
 * message. Soroban reports contract errors as `Error(Contract, #N)`.
 * Returns `null` when the failure is not a contract error.
 */
export function contractErrorCode(message: string): number | null {
  const match = /Error\(Contract, #(\d+)\)/.exec(message);
  return match?.[1] ? Number(match[1]) : null;
}
