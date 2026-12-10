import { describe, expect, it } from "vitest";
import { consentMessage } from "@/lib/credit-api";
import {
  SUPPORTED_LOCALES,
  detectDeviceLocale,
  findMissingKeys,
  loadLocaleChoice,
  messagesFor,
  resolveLocale,
  saveLocaleChoice,
} from "@/lib/i18n";
import type { TextStore } from "@/lib/saved-circles";
import en from "@/messages/en.json";
import pcm from "@/messages/pcm.json";
import yo from "@/messages/yo.json";

function extractPlaceholders(obj: unknown, out: Map<string, string[]>, prefix = ""): void {
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => extractPlaceholders(item, out, `${prefix}[${String(idx)}]`));
    return;
  }
  if (typeof obj === "object" && obj !== null) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      extractPlaceholders(v, out, prefix ? `${prefix}.${k}` : k);
    }
    return;
  }
  if (typeof obj === "string") {
    const matches = Array.from(obj.matchAll(/\{[a-zA-Z0-9_]+\}/g), (m) => m[0]).sort();
    out.set(prefix, matches);
  }
}

function memoryStore(): TextStore {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
  };
}

describe("i18n translation completeness", () => {
  it("every key in en.json exists and is non-empty in yo.json and pcm.json", () => {
    expect(findMissingKeys(en, yo)).toEqual([]);
    expect(findMissingKeys(en, pcm)).toEqual([]);
  });

  it("detects missing keys so CI fails when a translation omits a string", () => {
    const broken = { ...yo, nav: {} };
    expect(findMissingKeys(en, broken)).toContain("nav.back");
  });

  it("preserves all interpolation placeholders across en, yo, and pcm", () => {
    const enPh = new Map<string, string[]>();
    const yoPh = new Map<string, string[]>();
    const pcmPh = new Map<string, string[]>();
    extractPlaceholders(en, enPh);
    extractPlaceholders(yo, yoPh);
    extractPlaceholders(pcm, pcmPh);

    for (const [key, expected] of enPh.entries()) {
      expect(yoPh.get(key), `yo placeholder mismatch at ${key}`).toEqual(expected);
      expect(pcmPh.get(key), `pcm placeholder mismatch at ${key}`).toEqual(expected);
    }
  });
});

describe("locale detection, override, and consent text invariant", () => {
  it("maps device locale tags to en, yo, or pcm", () => {
    expect(detectDeviceLocale("yo")).toBe("yo");
    expect(detectDeviceLocale("yo-NG")).toBe("yo");
    expect(detectDeviceLocale("pcm-NG")).toBe("pcm");
    expect(detectDeviceLocale("en-NG")).toBe("en");
    expect(detectDeviceLocale("fr-FR")).toBe("en");
  });

  it("overrides system locale when explicitly selected and persists choice", async () => {
    const store = memoryStore();
    expect(await loadLocaleChoice(store)).toBe("system");
    await saveLocaleChoice(store, "yo");
    const saved = await loadLocaleChoice(store);
    expect(saved).toBe("yo");
    expect(resolveLocale(saved, "en-US")).toBe("yo");
    expect(resolveLocale("system", "pcm-NG")).toBe("pcm");
    for (const loc of SUPPORTED_LOCALES) {
      expect(messagesFor(loc).site.name).toBe("KoloCred");
    }
  });

  it("keeps the signed SEP-53 consent text strictly in English", () => {
    const text = consentMessage({
      passphrase: "Test SDF Network ; September 2015",
      member: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      lender: "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB2X3",
      expiresAt: "2027-01-01T00:00:00Z",
      nonce: "0123456789abcdef0123456789abcdef",
    });
    expect(text.startsWith("KoloCred consent v1\nnetwork: ")).toBe(true);
    expect(text).toContain("\nscope: summary\n");
  });
});
