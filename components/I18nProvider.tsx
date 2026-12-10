import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  loadLocaleChoice,
  messagesFor,
  resolveLocale,
  saveLocaleChoice,
  type Locale,
  type LocaleChoice,
  type Messages,
} from "@/lib/i18n";

interface I18nContextValue {
  choice: LocaleChoice;
  locale: Locale;
  messages: Messages;
  setChoice: (next: LocaleChoice) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue>({
  choice: "system",
  locale: "en",
  messages: messagesFor("en"),
  setChoice: async () => undefined,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoiceState] = useState<LocaleChoice>("system");

  useEffect(() => {
    let active = true;
    loadLocaleChoice(AsyncStorage)
      .then((saved) => {
        if (active) setChoiceState(saved);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const setChoice = useCallback(async (next: LocaleChoice) => {
    const saved = await saveLocaleChoice(AsyncStorage, next);
    setChoiceState(saved);
  }, []);

  const locale = useMemo(() => resolveLocale(choice), [choice]);
  const messages = useMemo(() => messagesFor(locale), [locale]);
  const value = useMemo(() => ({ choice, locale, messages, setChoice }), [choice, locale, messages, setChoice]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useMessages(): Messages {
  return useContext(I18nContext).messages;
}

export function useLocale(): I18nContextValue {
  return useContext(I18nContext);
}
