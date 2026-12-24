import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { currentLanguage, languageFor, LANGUAGES, loadLanguage, messages, saveLanguage, setLanguage, type Language } from "@/lib/i18n";
import en from "@/messages/en.json";

afterEach(() => setLanguage("en"));

const dir = new URL("../messages/", import.meta.url);
const catalogs: Record<string, unknown> = Object.fromEntries(
  readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .map((file) => [file.replace(/\.json$/, ""), JSON.parse(readFileSync(new URL(file, dir), "utf8")) as unknown]),
);

/** Every string in a catalog with its path, arrays included: "welcome.steps.0.title". */
function strings(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, child]) => strings(child, path ? `${path}.${key}` : key));
}

/** The shape of a catalog: its keys, array lengths and leaf types. */
function shape(node: unknown, path = ""): string[] {
  if (Array.isArray(node)) return [`${path}[${node.length}]`, ...node.flatMap((child, i) => shape(child, `${path}.${i}`))];
  if (typeof node === "object" && node !== null) return Object.entries(node).flatMap(([key, child]) => shape(child, path ? `${path}.${key}` : key));
  return [`${path}:${typeof node}`];
}

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(" ");

describe("message catalogs", () => {
  it("has a file for every language the app offers, and no other", () => {
    expect(Object.keys(catalogs).sort()).toEqual(LANGUAGES.map((language) => language.code).sort());
  });

  const translated = Object.entries(catalogs).filter(([code]) => code !== "en");

  it.each(Object.entries(catalogs))("%s has no empty string and is in composed (NFC) form", (_code, catalog) => {
    for (const [path, text] of strings(catalog)) {
      expect(text.trim(), path).not.toBe("");
      expect(text, path).toBe(text.normalize("NFC"));
    }
  });

  it.each(translated)("%s has every key of English and nothing more", (_code, catalog) => {
    expect(shape(catalog)).toEqual(shape(en));
  });

  it.each(translated)("%s keeps the placeholders of each English string", (_code, catalog) => {
    const english = new Map(strings(en));
    for (const [path, text] of strings(catalog)) expect(placeholders(text), path).toBe(placeholders(english.get(path) ?? ""));
  });

  it.each(translated)("%s keeps amounts, names of things and status codes as they are", (_code, catalog) => {
    const english = new Map(strings(en));
    const fixed = (path: string, text: string) => /^\d+$/.test(text) || /\.rounds\.\d+$/.test(path) || path === "site.name";
    for (const [path, text] of strings(catalog)) if (fixed(path, english.get(path) ?? "")) expect(text, path).toBe(english.get(path));
  });
});

describe("messages", () => {
  it("reads English until another language is chosen", () => {
    expect(messages.nav.back).toBe(en.nav.back);
  });

  it("keeps arrays and nested sections working through the view", () => {
    expect(Array.isArray(messages.welcome.steps)).toBe(true);
    expect(messages.welcome.steps.map((step) => step.title)).toEqual(en.welcome.steps.map((step) => step.title));
    expect(Object.keys(messages.create.units)).toEqual(Object.keys(en.create.units));
    expect(messages.errors.circle["2"]).toBe(en.errors.circle["2"]);
  });

  it("follows the language chosen after a section was captured", () => {
    const captured = messages.nav;
    for (const [code, catalog] of Object.entries(catalogs)) {
      setLanguage(code as Language);
      expect(captured.back).toBe((catalog as typeof en).nav.back);
      expect(messages.welcome.steps[0]?.title).toBe((catalog as typeof en).welcome.steps[0]?.title);
    }
  });
});

describe("languageFor", () => {
  it("picks the app language for a phone locale, and English otherwise", () => {
    expect(languageFor("en-NG")).toBe("en");
    expect(languageFor("fr-FR")).toBe("en");
    expect(languageFor(undefined)).toBe("en");
    expect(languageFor("")).toBe("en");
    for (const { code } of LANGUAGES) {
      expect(languageFor(code)).toBe(code);
      expect(languageFor(`${code.toUpperCase()}_NG`)).toBe(code);
    }
  });

  it("does not take inherited names for languages", () => {
    expect(languageFor("constructor")).toBe("en");
    expect(languageFor("__proto__")).toBe("en");
  });
});

describe("kept choice", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: async (key: string) => data.get(key) ?? null, setItem: async (key: string, value: string) => void data.set(key, value) };
  };

  it("is null until a language is saved, then returned", async () => {
    const store = memory();
    expect(await loadLanguage(store)).toBeNull();
    await saveLanguage(store, "en");
    expect(await loadLanguage(store)).toBe("en");
  });

  it("ignores a value that is not a language", async () => {
    const store = memory();
    await store.setItem("kolocred.language.v1", "toString");
    expect(await loadLanguage(store)).toBeNull();
    expect(currentLanguage()).toBe("en");
  });
});
