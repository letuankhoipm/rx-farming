import { PaintedSprite } from '@game-core/structures/house-painter';
import { AnimalSpecies, LivestockError, LivestockErrorCode, LocalText, PenType } from '@livestock/index';
import { paintAnimal } from '@render/livestock/animal-painter';
import { paintShelter } from '@render/livestock/pen-painter';
import { I18nService, TranslationKey } from '@settings/index';

/** A name in the language of the settings. */
export function livestockText(text: LocalText, i18n: I18nService): string {
  return text[i18n.language];
}

/** Coins with the separators of the language: 5,000 / 5.000. */
export function livestockCoins(n: number, i18n: I18nService): string {
  return Math.round(n).toLocaleString(i18n.language === 'vi' ? 'vi-VN' : 'en-US');
}

const ERROR_KEYS: Partial<Record<LivestockErrorCode, TranslationKey>> = {
  badPlace: 'livestockErr.badPlace',
  wrongPen: 'livestockErr.wrongPen',
  full: 'livestockErr.full',
  empty: 'livestockErr.empty',
  level: 'livestockErr.level',
  coins: 'livestockErr.coins',
  noFeed: 'livestockErr.noFeed',
  notHungry: 'livestockErr.notHungry',
  noMedicine: 'livestockErr.noMedicine',
  notSick: 'livestockErr.notSick',
  notDirty: 'livestockErr.notDirty',
  nothing: 'livestockErr.nothing',
  notGrown: 'livestockErr.notGrown',
  maxLevel: 'livestockErr.maxLevel',
  noCrop: 'livestockErr.noCrop',
  stock: 'livestockErr.stock',
};

/** What to tell the player when an action is refused. */
export function livestockErrorText(error: LivestockError, i18n: I18nService): string {
  const need = error.need === undefined ? '' : error.code === 'coins' ? livestockCoins(error.need, i18n) : String(error.need);
  return i18n.t(ERROR_KEYS[error.code] ?? 'livestockErr.other', { need });
}

const ICONS = new Map<string, string>();

/** A painted sprite as a picture for the dialogs, scaled up without blur. */
function spriteUrl(sprite: PaintedSprite, scale: number): string {
  const { canvas } = sprite;
  const element = document.createElement('canvas');
  element.width = canvas.width * scale;
  element.height = canvas.height * scale;
  const ctx = element.getContext('2d');
  if (!ctx) return '';
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (!canvas.filled(x, y)) continue;
      ctx.fillStyle = `#${canvas.get(x, y).toString(16).padStart(6, '0')}`;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return element.toDataURL();
}

/** The picture of a species in the dialogs: the grown animal as the map draws it. */
export function animalIcon(species: AnimalSpecies, fleece = 1): string {
  const key = `${species.id}:${fleece}`;
  let url = ICONS.get(key);
  if (!url) {
    const { painter, color, accent, detail } = species.visual;
    url = spriteUrl(paintAnimal({ painter, color, accent, detail, drawnSize: 1 }, 'idle', 0, fleece), 1);
    ICONS.set(key, url);
  }
  return url;
}

/** The picture of a pen type in the dialogs: its shelter, as the map draws it. */
export function penIcon(type: PenType, level = 0): string {
  const key = `pen:${type.id}:${level}`;
  let url = ICONS.get(key);
  if (!url) {
    url = spriteUrl(paintShelter({ ground: type.ground, cols: type.cols, look: type.look, level }), 1);
    ICONS.set(key, url);
  }
  return url;
}
