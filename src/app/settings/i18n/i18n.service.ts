import { Injectable } from '@angular/core';
import { EN, TranslationKey } from './translations.en';

/** Fills `{name}` placeholders; a missing one stays as written, so the gap is easy to spot. */
export function translate(key: TranslationKey, params?: Record<string, string | number>): string {
  const text = EN[key];
  return params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole)) : text;
}

/** Texts of the control panel. Every string goes through here, none is written in a template. */
@Injectable({ providedIn: 'root' })
export class I18nService {
  public t(key: TranslationKey, params?: Record<string, string | number>): string {
    return translate(key, params);
  }
}
