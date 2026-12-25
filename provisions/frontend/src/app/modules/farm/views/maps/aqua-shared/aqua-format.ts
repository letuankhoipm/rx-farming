import { AquaError, LocalText } from '@aquaculture/index';
import { I18nService, TranslationKey } from '@settings/index';

/** A name in the language of the settings. */
export function localText(text: LocalText, i18n: I18nService): string {
  return text[i18n.language];
}

/** Coins with the separators of the language: 5,000 / 5.000. */
export function formatCoins(n: number, i18n: I18nService): string {
  return Math.round(n).toLocaleString(i18n.language === 'vi' ? 'vi-VN' : 'en-US');
}

/** A short time left, as `m:ss` (or `h:mm:ss`). */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const ERROR_KEYS: Partial<Record<AquaError['code'], TranslationKey>> = {
  coins: 'aquaErr.coins',
  level: 'aquaErr.level',
  notHungry: 'aquaErr.notHungry',
  notReady: 'aquaErr.notReady',
  storm: 'aquaErr.storm',
  notNeeded: 'aquaErr.notNeeded',
  nothing: 'aquaErr.nothing',
};

/** What to tell the player when an action is refused. */
export function errorText(error: AquaError, i18n: I18nService): string {
  return i18n.t(ERROR_KEYS[error.code] ?? 'aquaErr.other', { need: error.need === undefined ? '' : formatCoins(error.need, i18n) });
}
