import { Keypair, Networks, WebAuth } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import { describe, expect, it } from "vitest";
import { CreditApi, CreditApiError, consentMessage, isActive, newNonce, readCreditApiUrl, rfc3339, type Consent } from "@/lib/credit-api";
import { createMemberKey, loadMemberSigner, sep53Digest, type KeyStore, type MemberSigner } from "@/lib/keys";

const PASSPHRASE = Networks.TESTNET;
const SERVER = Keypair.random();
const LENDER = Keypair.random().publicKey();

async function member(): Promise<MemberSigner> {
  let saved: { address: string; secret: string } | null = null;
  const store: KeyStore = {
    readAddress: async () => saved?.address ?? null,
    readSecret: async () => saved?.secret ?? null,
    save: async (address, secret) => {
      saved = { address, secret };
    },
    clear: async () => {
      saved = null;
    },
  };
  await createMemberKey(store);
  const signer = await loadMemberSigner(store, PASSPHRASE);
  if (!signer) throw new Error("no signer");
  return signer;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fake API that verifies the SEP-10 challenge and the SEP-53 consent signature as the real one must. */
function fakeApi(account: string) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const stored = new Map<string, { id: string; member: string; lender: string; scope: string; expires_at: string; nonce: string; message: string; signature: string; created_at: string; revoked_at: string | null }>();
  const fetcher = async (url: string, init?: RequestInit): Promise<Response> => {
    calls.push({ url, init });
    const path = url.replace("https://api.test", "");
    if (path.startsWith("/auth?")) {
      const transaction = WebAuth.buildChallengeTx(SERVER, account, "api.test", 300, PASSPHRASE, "api.test");
      return json(200, { transaction, network_passphrase: PASSPHRASE });
    }
    if (path === "/auth") {
      const { transaction } = JSON.parse(String(init?.body)) as { transaction: string };
      WebAuth.verifyChallengeTxSigners(transaction, SERVER.publicKey(), PASSPHRASE, [account], "api.test", "api.test");
      return json(200, { token: "token-1", expires_at: "2099-01-01T00:00:00Z" });
    }
    if ((init?.headers as Record<string, string> | undefined)?.authorization !== "Bearer token-1") return json(401, { error: { code: "UNAUTHORIZED", message: "no" } });
    if (path === "/consents" && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { lender: string; expires_at: string; nonce: string; signature: string };
      const message = consentMessage({ passphrase: PASSPHRASE, member: account, lender: body.lender, expiresAt: body.expires_at, nonce: body.nonce });
      if (!Keypair.fromPublicKey(account).verify(sep53Digest(message), Buffer.from(body.signature, "base64"))) {
        return json(400, { error: { code: "INVALID_PARAMS", message: "bad signature" } });
      }
      const record = { id: "c1", member: account, lender: body.lender, scope: "summary", expires_at: body.expires_at, nonce: body.nonce, message, signature: body.signature, created_at: "2026-12-05T00:00:00Z", revoked_at: null };
      stored.set(record.id, record);
      return json(201, record);
    }
    if (path.startsWith("/consents/") && init?.method === "DELETE") {
      const id = decodeURIComponent(path.slice("/consents/".length));
      const existing = stored.get(id);
      if (!existing) return json(404, { error: { code: "NOT_FOUND", message: "Consent not found" } });
      if (existing.revoked_at !== null) return json(409, { error: { code: "ALREADY_REVOKED", message: "Consent already revoked" } });
      existing.revoked_at = "2026-12-06T00:00:00Z";
      return json(200, existing);
    }
    if (path === "/consents") return json(200, { consents: Array.from(stored.values()) });
    if (path === `/members/${account}/access-log`) return json(200, { entries: [{ id: 1, lender: LENDER, route: "summary", allowed: false, reason: "NO_CONSENT", at: "2026-12-05T00:00:00Z" }] });
    return json(404, { error: { code: "NOT_FOUND", message: "Unknown route" } });
  };
  return { calls, fetcher };
}

describe("readCreditApiUrl", () => {
  it("accepts https, and http on localhost only", () => {
    expect(readCreditApiUrl(undefined)).toBeNull();
    expect(readCreditApiUrl(" ")).toBeNull();
    expect(readCreditApiUrl("https://api.kolocred.test/")).toBe("https://api.kolocred.test");
    expect(readCreditApiUrl("http://localhost:3000")).toBe("http://localhost:3000");
    expect(() => readCreditApiUrl("http://api.kolocred.test")).toThrow(/https/);
    expect(() => readCreditApiUrl("nope")).toThrow(/not a URL/);
  });
});

describe("consent message", () => {
  it("has one field per line and no trailing newline, exactly as docs/API.md", () => {
    const message = consentMessage({ passphrase: PASSPHRASE, member: "GM", lender: "GL", expiresAt: "2027-06-01T00:00:00Z", nonce: "ab" });
    expect(message).toBe(`KoloCred consent v1\nnetwork: ${PASSPHRASE}\nmember: GM\nlender: GL\nscope: summary\nexpires_at: 2027-06-01T00:00:00Z\nnonce: ab`);
  });

  it("formats times in UTC to the second and makes 32-character nonces", () => {
    expect(rfc3339(new Date(Date.UTC(2027, 5, 1, 12, 30, 5, 999)))).toBe("2027-06-01T12:30:05Z");
    expect(newNonce()).toMatch(/^[0-9a-f]{32}$/);
    expect(newNonce()).not.toBe(newNonce());
  });

  it("tells active consents from revoked and expired ones", () => {
    const base: Consent = { id: "1", member: "GM", lender: "GL", scope: "summary", expiresAt: "2027-01-01T00:00:00Z", createdAt: "", revokedAt: null };
    const now = new Date("2026-12-05T00:00:00Z");
    expect(isActive(base, now)).toBe(true);
    expect(isActive({ ...base, revokedAt: "2026-12-04T00:00:00Z" }, now)).toBe(false);
    expect(isActive({ ...base, expiresAt: "2026-12-01T00:00:00Z" }, now)).toBe(false);
  });
});

describe("CreditApi", () => {
  it("signs in with SEP-10 once and grants a consent the API can verify", async () => {
    const signer = await member();
    const api = fakeApi(signer.address);
    const client = new CreditApi("https://api.test", signer, PASSPHRASE, api.fetcher);
    const consent = await client.grant(LENDER, new Date("2027-06-01T00:00:00.500Z"), "0".repeat(32));
    expect(consent).toMatchObject({ id: "c1", lender: LENDER, expiresAt: "2027-06-01T00:00:00Z", revokedAt: null });
    expect(await client.consents()).toHaveLength(1);
    expect(await client.accessLog()).toHaveLength(1);
    expect(api.calls.filter((call) => call.url.includes("/auth"))).toHaveLength(2);
  });

  it("refuses a challenge for another network before signing", async () => {
    const signer = await member();
    const fetcher = async () => json(200, { transaction: "AAAA", network_passphrase: Networks.PUBLIC });
    await expect(new CreditApi("https://api.test", signer, PASSPHRASE, fetcher).signIn()).rejects.toThrow(/another network/);
  });

  it("refuses a challenge made for another account", async () => {
    const signer = await member();
    const other = fakeApi(Keypair.random().publicKey());
    await expect(new CreditApi("https://api.test", signer, PASSPHRASE, other.fetcher).signIn()).rejects.toThrow(/not for this account/);
  });

  it("reports API errors with their code, and an unreachable API as UNREACHABLE", async () => {
    const signer = await member();
    const refusing = async () => json(503, { error: { code: "UPSTREAM_UNAVAILABLE", message: "down" } });
    await expect(new CreditApi("https://api.test", signer, PASSPHRASE, refusing).consents()).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE", status: 503 });
    const offline = async (): Promise<Response> => Promise.reject(new TypeError("Network request failed"));
    const error = await new CreditApi("https://api.test", signer, PASSPHRASE, offline).consents().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CreditApiError);
    expect(error).toMatchObject({ code: "UNREACHABLE" });
  });
});

describe("CreditApi.revoke", () => {
  it("revokes an active consent once and returns its revoked timestamp", async () => {
    const signer = await member();
    const api = fakeApi(signer.address);
    const client = new CreditApi("https://api.test", signer, PASSPHRASE, api.fetcher);
    const granted = await client.grant(LENDER, new Date("2027-06-01T00:00:00Z"), "1".repeat(32));
    const revoked = await client.revoke(granted.id);
    expect(revoked).toMatchObject({ id: "c1", lender: LENDER, revokedAt: "2026-12-06T00:00:00Z" });
    expect(api.calls.filter((call) => call.init?.method === "DELETE")).toHaveLength(1);
    const list = await client.consents();
    expect(list[0]?.revokedAt).toBe("2026-12-06T00:00:00Z");
  });

  it("reports ALREADY_REVOKED, NOT_FOUND, and UNREACHABLE errors", async () => {
    const signer = await member();
    const api = fakeApi(signer.address);
    const client = new CreditApi("https://api.test", signer, PASSPHRASE, api.fetcher);
    await client.grant(LENDER, new Date("2027-06-01T00:00:00Z"), "2".repeat(32));
    await client.revoke("c1");
    await expect(client.revoke("c1")).rejects.toMatchObject({ code: "ALREADY_REVOKED", status: 409 });
    await expect(client.revoke("missing")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });

    const offline = async (): Promise<Response> => Promise.reject(new TypeError("Network request failed"));
    const error = await new CreditApi("https://api.test", signer, PASSPHRASE, offline).revoke("c1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CreditApiError);
    expect(error).toMatchObject({ code: "UNREACHABLE" });
  });
});
