'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { messages, DEFAULT_LOCALE, type Locale } from './messages';

type Params = Record<string, string | number>;

interface I18nContext {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (path: string, params?: Params) => string;
}

const Ctx = createContext<I18nContext | null>(null);

function resolve(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

function interpolate(s: string, params?: Params): string {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
}

export function I18nProvider({ children, initial = DEFAULT_LOCALE }: { children: React.ReactNode; initial?: Locale }) {
  const [locale, setLocale] = useState<Locale>(initial);

  const t = useCallback(
    (path: string, params?: Params): string => {
      // Current locale → German fallback (source of truth) → the raw key.
      const hit = resolve(messages[locale], path) ?? resolve(messages.de, path);
      return typeof hit === 'string' ? interpolate(hit, params) : path;
    },
    [locale],
  );

  const value = useMemo<I18nContext>(() => ({ locale, setLocale, t }), [locale, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n must be used within <I18nProvider>');
  return ctx;
}

/** Convenience: just the translate function. */
export function useT(): I18nContext['t'] {
  return useI18n().t;
}
