/**
 * The app's languages (docs/DECISIONS.md, "Yoruba and Pidgin from the same
 * message files"). `messages` reads the current language each time a string
 * is used, so a screen that keeps `const t = messages.record` at the top of
 * its file still shows the language chosen later.
 */
import en from "@/messages/en.json";
import pcm from "@/messages/pcm.json";
import yo from "@/messages/yo.json";

export type Messages = typeof en;
export type Language = "en" | "yo" | "pcm";

/** Names are shown in their own language so a member can find theirs. */
export const LANGUAGES: readonly { code: Language; name: string }[] = [
  { code: "en", name: "English" },
  { code: "yo", name: "Yorùbá" },
  { code: "pcm", name: "Pidgin" },
];

const catalogs: Record<Language, Messages> = { en, yo, pcm };

let current: Language = "en";

export function currentLanguage(): Language {
  return current;
}

export function setLanguage(language: Language): void {
  current = language;
}

function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && Object.hasOwn(catalogs, value);
}

/** The app language for a phone locale such as "yo-NG"; English when there is no translation. */
export function languageFor(locale: string | undefined): Language {
  const code = locale?.toLowerCase().split(/[-_]/)[0];
  return isLanguage(code) ? code : "en";
}

/** The language kept on the phone, or `null` when the member never chose one. */
export async function loadLanguage(store: { getItem(key: string): Promise<string | null> }): Promise<Language | null> {
  const value = await store.getItem(LANGUAGE_KEY);
  return isLanguage(value) ? value : null;
}

export async function saveLanguage(store: { setItem(key: string, value: string): Promise<void> }, language: Language): Promise<void> {
  await store.setItem(LANGUAGE_KEY, language);
}

const LANGUAGE_KEY = "kolocred.language.v1";

// A view of the catalog at `path`: reads go to the current language, while the
// target (English) only gives the proxy its shape, so arrays stay arrays.
function view<T extends object>(target: T, path: readonly string[]): T {
  const node = (): object => path.reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], catalogs[current]) as object;
  return new Proxy(target, {
    get(_, key) {
      const value: unknown = Reflect.get(node(), key);
      return typeof key === "string" && typeof value === "object" && value !== null ? view(value, [...path, key]) : value;
    },
    has: (_, key) => Reflect.has(node(), key),
    ownKeys: () => Reflect.ownKeys(node()),
    getOwnPropertyDescriptor: (_, key) => Reflect.getOwnPropertyDescriptor(node(), key),
  });
}

/** Every string the screens show, in the current language. */
export const messages: Messages = view(en, []);
