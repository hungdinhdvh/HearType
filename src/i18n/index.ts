import { messages, type MessageKey } from './messages';

export { messages, type MessageKey };
export type Lang = 'vi' | 'en';
export type T = (key: MessageKey, params?: Record<string, string | number>) => string;

/** 'auto' follows the browser: Vietnamese for vi*, English for everything else (spec 5.10). */
export function resolveLang(setting: 'auto' | Lang, navigatorLang: string): Lang {
  if (setting !== 'auto') return setting;
  return navigatorLang.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

export function createT(lang: Lang): T {
  const table = messages[lang];
  return (key, params) =>
    table[key].replace(/\{(\w+)\}/g, (hole, name: string) => (params && name in params ? String(params[name]) : hole));
}
