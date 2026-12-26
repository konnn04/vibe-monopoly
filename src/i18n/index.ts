import { LocaleCode, LocalizedText } from '../packages/game-core/types';
import { CONTENT } from './content';
import { en } from './locales/en';
import { es } from './locales/es';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { MessageKey, Messages, vi } from './locales/vi';
import { zh } from './locales/zh';

export type { MessageKey };

/** To add a language: add its code to LocaleCode and LocaleCodeSchema, create locales/<code>.ts, register it here. */
export const LOCALES: Readonly<Record<LocaleCode, { label: string; messages: Messages }>> = {
  vi: { label: 'Tiếng Việt', messages: vi },
  en: { label: 'English', messages: en },
  zh: { label: '中文', messages: zh },
  ja: { label: '日本語', messages: ja },
  ko: { label: '한국어', messages: ko },
  es: { label: 'Español', messages: es },
};

export type Params = Readonly<Record<string, string | number>>;

export function translate(lang: LocaleCode, key: MessageKey, params?: Params): string {
  const text = LOCALES[lang].messages[key];
  return params ? text.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : text;
}

/** Board content (tile, card and map names). Falls back to English, then drops notes in brackets. */
export function localize(text: LocalizedText, lang: LocaleCode): string {
  const own = text[lang];
  const value = own ?? (lang !== 'vi' && lang !== 'en' ? CONTENT.get(text.en)?.[lang] : undefined) ?? text.en;
  return value.replace(/\s*\([^)]*\)\s*$/, '');
}

const TAGS: Record<LocaleCode, string> = { vi: 'vi-VN', en: 'en-US', zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', es: 'es-ES' };
const formatters = new Map<LocaleCode, Intl.NumberFormat>();
export function money(amount: number, lang: LocaleCode): string {
  let f = formatters.get(lang);
  if (!f) formatters.set(lang, (f = new Intl.NumberFormat(TAGS[lang])));
  return `${f.format(Math.round(amount))}K`;
}

export function detectLocale(): LocaleCode {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const code = tag.slice(0, 2).toLowerCase();
    if (code in LOCALES) return code as LocaleCode;
  }
  return 'vi';
}
