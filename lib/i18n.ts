/**
 * App localization for English (`en`), Yoruba (`yo`), and Nigerian Pidgin (`pcm`).
 *
 * Defaults to the device's system language, with an explicit override saved in
 * AsyncStorage from My savings record. Amounts, addresses, and the signed SEP-53
 * consent message (`lib/credit-api.ts`) always remain in English.
 */
import type { TextStore } from "@/lib/saved-circles";
import en from "@/messages/en.json";
import pcm from "@/messages/pcm.json";
import yo from "@/messages/yo.json";

export type Messages = typeof en;
export type Locale = "en" | "yo" | "pcm";
export type LocaleChoice = "system" | Locale;

export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "yo", "pcm"];
export const LOCALE_CHOICES: readonly LocaleChoice[] = ["system", "en", "yo", "pcm"];
const LOCALE_KEY = "kolocred.locale.v1";

const CATALOGS: Record<Locale, Messages> = {
  en,
  yo,
  pcm,
};

/** Maps a BCP-47 locale tag (e.g. "yo-NG", "pcm-NG", "en-NG") to a supported locale. */
export function detectDeviceLocale(tag?: string): Locale {
  const candidate = (tag ?? systemLocaleTag()).trim().toLowerCase();
  if (candidate === "yo" || candidate.startsWith("yo-") || candidate.startsWith("yo_")) return "yo";
  if (candidate === "pcm" || candidate.startsWith("pcm-") || candidate.startsWith("pcm_")) return "pcm";
  return "en";
}

function systemLocaleTag(): string {
  try {
    const nav = (globalThis as { navigator?: { language?: string } }).navigator;
    if (nav?.language) return nav.language;
  } catch {
    // Ignore environments without navigator.
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale ?? "en";
  } catch {
    return "en";
  }
}

export function resolveLocale(choice: LocaleChoice, deviceTag?: string): Locale {
  return choice === "system" ? detectDeviceLocale(deviceTag) : choice;
}

export function messagesFor(locale: Locale): Messages {
  return CATALOGS[locale] ?? en;
}

export async function loadLocaleChoice(store: TextStore): Promise<LocaleChoice> {
  const raw = await store.getItem(LOCALE_KEY);
  if (raw === "system" || raw === "en" || raw === "yo" || raw === "pcm") return raw;
  return "system";
}

export async function saveLocaleChoice(store: TextStore, choice: LocaleChoice): Promise<LocaleChoice> {
  await store.setItem(LOCALE_KEY, choice);
  return choice;
}

/**
 * Recursively compares a candidate translation object against the English
 * reference and returns every missing key path (dot-separated).
 */
export function findMissingKeys(reference: unknown, candidate: unknown, prefix = ""): string[] {
  if (Array.isArray(reference)) {
    if (!Array.isArray(candidate) || candidate.length !== reference.length) {
      return [prefix || "(root)"];
    }
    const missing: string[] = [];
    for (let i = 0; i < reference.length; i += 1) {
      missing.push(...findMissingKeys(reference[i], candidate[i], `${prefix}[${String(i)}]`));
    }
    return missing;
  }
  if (typeof reference === "object" && reference !== null) {
    if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) {
      return [prefix || "(root)"];
    }
    const missing: string[] = [];
    const candMap = candidate as Record<string, unknown>;
    for (const [key, value] of Object.entries(reference as Record<string, unknown>)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (!(key in candMap)) {
        missing.push(path);
      } else {
        missing.push(...findMissingKeys(value, candMap[key], path));
      }
    }
    return missing;
  }
  if (typeof reference === "string" && (typeof candidate !== "string" || candidate.trim().length === 0)) {
    return [prefix || "(root)"];
  }
  return [];
}
