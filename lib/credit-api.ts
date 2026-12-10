/**
 * The app's side of kolocred-credit-api (its docs/API.md): SEP-10 sign-in,
 * consents signed with SEP-53, and the access log. Only the member's own
 * routes; lenders use the API directly.
 *
 * `fetch` and the clock are injected so the flows are tested without a
 * server.
 */
import { TransactionBuilder } from "@stellar/stellar-sdk";
import type { MemberSigner } from "@/lib/keys";

export interface Consent {
  id: string;
  member: string;
  lender: string;
  scope: string;
  expiresAt: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface AccessEntry {
  id: number;
  lender: string;
  route: string;
  allowed: boolean;
  reason: string | null;
  at: string;
}

/** The API answered with an error body, or could not be reached (`code` "UNREACHABLE"). */
export class CreditApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "CreditApiError";
  }
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Reads the API's base URL: `https`, or `http` on localhost for development. `null` when not set. */
export function readCreditApiUrl(text: string | undefined): string | null {
  const value = text?.trim() ?? "";
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`EXPO_PUBLIC_CREDIT_API_URL is not a URL: "${value}"`);
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new Error("EXPO_PUBLIC_CREDIT_API_URL must use https");
  }
  return url.origin + url.pathname.replace(/\/+$/, "");
}

/** The exact consent message of docs/API.md ("Consents"): one field per line, no trailing newline. */
export function consentMessage(fields: { passphrase: string; member: string; lender: string; expiresAt: string; nonce: string }): string {
  return [
    "KoloCred consent v1",
    `network: ${fields.passphrase}`,
    `member: ${fields.member}`,
    `lender: ${fields.lender}`,
    "scope: summary",
    `expires_at: ${fields.expiresAt}`,
    `nonce: ${fields.nonce}`,
  ].join("\n");
}

/** An RFC 3339 time in UTC with seconds precision, as the API expects. */
export function rfc3339(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** 32 hex characters from the platform's secure random source. */
export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

interface RawConsent {
  id: string;
  member: string;
  lender: string;
  scope: string;
  expires_at: string;
  created_at: string;
  revoked_at: string | null;
}

const toConsent = (raw: RawConsent): Consent => ({
  id: raw.id,
  member: raw.member,
  lender: raw.lender,
  scope: raw.scope,
  expiresAt: raw.expires_at,
  createdAt: raw.created_at,
  revokedAt: raw.revoked_at,
});

/** Whether a consent still lets its lender read the record at `now`. */
export function isActive(consent: Consent, now: Date): boolean {
  return consent.revokedAt === null && Date.parse(consent.expiresAt) > now.getTime();
}

export class CreditApi {
  private token: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly signer: MemberSigner,
    private readonly passphrase: string,
    private readonly fetcher: Fetch = (url, init) => fetch(url, init),
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (init.body) headers["content-type"] = "application/json";
    if (auth) headers.authorization = `Bearer ${await this.signIn()}`;
    let response: Response;
    try {
      response = await this.fetcher(`${this.baseUrl}${path}`, { ...init, headers });
    } catch (error) {
      throw new CreditApiError("UNREACHABLE", error instanceof Error ? error.message : String(error), null);
    }
    const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    if (!response.ok) {
      if (response.status === 401) this.token = null;
      throw new CreditApiError(body?.error?.code ?? "INTERNAL", body?.error?.message ?? `HTTP ${String(response.status)}`, response.status);
    }
    return body as T;
  }

  /**
   * Signs in with SEP-10, once per token: checks the challenge is for this
   * account and network before the member's key signs it.
   */
  async signIn(): Promise<string> {
    if (this.token && this.token.expiresAt - 60_000 > this.now().getTime()) return this.token.value;
    const challenge = await this.request<{ transaction: string; network_passphrase: string }>(
      `/auth?account=${encodeURIComponent(this.signer.address)}`,
      {},
      false,
    );
    if (challenge.network_passphrase !== this.passphrase) throw new CreditApiError("INVALID_PARAMS", "The credit API is on another network", null);
    const tx = TransactionBuilder.fromXDR(challenge.transaction, this.passphrase);
    const operations = "operations" in tx ? tx.operations : [];
    if (operations.length === 0 || operations.some((op) => op.type !== "manageData") || operations[0]?.source !== this.signer.address) {
      throw new CreditApiError("INVALID_PARAMS", "The sign-in challenge is not for this account", null);
    }
    const { signedTxXdr } = await this.signer.signTransaction(challenge.transaction, { networkPassphrase: this.passphrase });
    const session = await this.request<{ token: string; expires_at: string }>("/auth", { method: "POST", body: JSON.stringify({ transaction: signedTxXdr }) }, false);
    this.token = { value: session.token, expiresAt: Date.parse(session.expires_at) };
    return session.token;
  }

  async consents(): Promise<Consent[]> {
    const body = await this.request<{ consents: RawConsent[] }>("/consents");
    return body.consents.map(toConsent);
  }

  /** Signs the consent message on the phone and sends it with its fields. */
  async grant(lender: string, expiresAt: Date, nonce: string = newNonce()): Promise<Consent> {
    const expires = rfc3339(expiresAt);
    const message = consentMessage({ passphrase: this.passphrase, member: this.signer.address, lender, expiresAt: expires, nonce });
    const signature = await this.signer.signMessage(message);
    const raw = await this.request<RawConsent>("/consents", { method: "POST", body: JSON.stringify({ lender, expires_at: expires, nonce, signature }) });
    return toConsent(raw);
  }

  async accessLog(): Promise<AccessEntry[]> {
    const body = await this.request<{ entries: AccessEntry[] }>(`/members/${encodeURIComponent(this.signer.address)}/access-log`);
    return body.entries;
  }

  /** Lists circle contract addresses indexed for this member by the credit API. */
  async memberCircles(): Promise<string[]> {
    const body = await this.request<{ circles: (string | { address: string })[] }>(
      `/members/${encodeURIComponent(this.signer.address)}/circles`,
    );
    return body.circles
      .map((item) => (typeof item === "string" ? item : item.address))
      .filter((addr): addr is string => typeof addr === "string" && addr.length > 0);
  }
}

/**
 * Queries the credit API for the member's circles, skips any already saved on
 * this phone, and verifies each candidate with `verify` (i.e. `readCircle`) so
 * a bad API answer can never add a contract from another deployment.
 */
export async function discoverVerifiedCircles(
  api: Pick<CreditApi, "memberCircles">,
  verify: (address: string) => Promise<unknown>,
  existingAddresses: ReadonlySet<string>,
): Promise<string[]> {
  const raw = await api.memberCircles();
  const candidates = Array.from(new Set(raw)).filter((addr) => !existingAddresses.has(addr));
  const verified: string[] = [];
  for (const address of candidates) {
    try {
      await verify(address);
      verified.push(address);
    } catch {
      // Skip contracts that fail readCircle or belong to another deployment.
    }
  }
  return verified;
}
