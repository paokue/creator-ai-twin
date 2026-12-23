import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDictionary, isLocale, pickLocale, type Dictionary, type Locale } from '@twinme/shared';
import { getLocales } from 'expo-localization';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

const KEY = 'twinme.locale';
const API = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api';

type Ctx = { lang: Locale; t: Dictionary; ready: boolean; setLang: (l: Locale) => void };
const I18nContext = createContext<Ctx | null>(null);

function deviceLocale(): Locale {
  return pickLocale(getLocales().map((l) => l.languageTag));
}

/** App language: saved choice, else the phone's language (English, Korean or Vietnamese), else English. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Locale>(deviceLocale);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((saved) => {
        if (isLocale(saved)) setLangState(saved);
      })
      .finally(() => setReady(true));
  }, []);

  function setLang(next: Locale) {
    setLangState(next);
    AsyncStorage.setItem(KEY, next).catch(() => {});
    // Keep the profile in sync so the twin replies in this language (ignored when signed out).
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      fetch(`${API}/me`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify({ locale: next }),
      }).catch(() => {});
    });
  }

  return (
    <I18nContext.Provider value={{ lang, t: getDictionary(lang), ready, setLang }}>{children}</I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
