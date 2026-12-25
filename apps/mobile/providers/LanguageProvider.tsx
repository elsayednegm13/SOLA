import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Language } from '@sola/shared';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setApiLanguage } from '@/services/api-client';

const LANGUAGE_KEY = '@sola_language_v1';

interface LanguageContextValue {
  language: Language;
  isRTL: boolean;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'ar',
  isRTL: true,
  setLanguage: () => {},
  toggleLanguage: () => {},
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('ar');

  useEffect(() => {
    setApiLanguage(language);
  }, [language]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(LANGUAGE_KEY)
      .then((stored) => {
        if (!mounted) return;
        if (stored === 'ar' || stored === 'en') {
          setLanguageState(stored);
          setApiLanguage(stored);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    setApiLanguage(lang);
    AsyncStorage.setItem(LANGUAGE_KEY, lang).catch(() => {});
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const next: Language = prev === 'ar' ? 'en' : 'ar';
      setApiLanguage(next);
      AsyncStorage.setItem(LANGUAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      isRTL: language === 'ar',
      setLanguage,
      toggleLanguage,
    }),
    [language, setLanguage, toggleLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
