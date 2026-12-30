import { useCallback } from 'react';
import enJson from './en.json';
import trJson from './tr.json';
import { useAppStore } from '../store/useAppStore';
import type { LanguageCode } from '../types/app';

export type TranslationKey = keyof typeof enJson;
type TranslationParams = Record<string, string | number>;

const en: Record<TranslationKey, string> = enJson;
const tr: Record<TranslationKey, string> = trJson;

const dictionaries: Record<LanguageCode, Record<TranslationKey, string>> = {
  en,
  tr,
};

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = params[key];
    return value !== undefined ? String(value) : match;
  });
}

export function useTranslation(): {
  t: (key: TranslationKey, params?: TranslationParams) => string;
  language: LanguageCode;
} {
  const language = useAppStore((state) => state.preferences.language);
  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) =>
      interpolate(dictionaries[language][key], params),
    [language],
  );
  return { t, language };
}
