import { Injectable } from '@angular/core';
import { SettingsStore } from './settings.store';
import { EN, TranslationKey } from './i18n/translations.en';
import { VI } from './i18n/translations.vi';

export type Language = 'en' | 'vi';

const DICTIONARIES: Readonly<Record<Language, Readonly<Record<TranslationKey, string>>>> = { en: EN, vi: VI };

/** Fills `{name}` placeholders; a missing one stays as written, so the gap is easy to spot. */
export function translate(key: TranslationKey, params?: Record<string, string | number>, language: Language = 'en'): string {
  const text = (DICTIONARIES[language] ?? EN)[key];
  return params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole)) : text;
}

/**
 * Texts of the UI, in the language of the `language` setting. Every string goes through here, none is written in a
 * template. Reads a signal, so a template that calls `t` follows a change of language.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  constructor(private readonly _settings: SettingsStore) {}

  public get language(): Language {
    return this._settings.values().language === 'vi' ? 'vi' : 'en';
  }

  public t(key: TranslationKey, params?: Record<string, string | number>): string {
    return translate(key, params, this.language);
  }
}
