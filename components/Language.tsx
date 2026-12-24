import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { currentLanguage, languageFor, loadLanguage, saveLanguage, setLanguage, type Language } from "@/lib/i18n";

interface LanguageValue {
  language: Language;
  /** Switches the app now and keeps the choice on this phone. */
  choose: (language: Language) => void;
}

const LanguageContext = createContext<LanguageValue | null>(null);

/**
 * Starts in the phone's language, then switches to the member's saved choice
 * once it is read. A screen that calls `useLanguage()` draws again when the
 * language changes; `messages` (lib/i18n.ts) then returns the new strings.
 */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setCurrent] = useState<Language>(() => {
    setLanguage(languageFor(Intl.DateTimeFormat().resolvedOptions().locale));
    return currentLanguage();
  });

  useEffect(() => {
    void loadLanguage(AsyncStorage).then((saved) => {
      if (!saved) return;
      setLanguage(saved);
      setCurrent(saved);
    });
  }, []);

  const choose = useCallback((next: Language) => {
    setLanguage(next);
    setCurrent(next);
    void saveLanguage(AsyncStorage, next);
  }, []);

  const value = useMemo(() => ({ language, choose }), [language, choose]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageValue {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside LanguageProvider");
  return value;
}
