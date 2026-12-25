import { SeaError, SeaEvent, SeafoodFactory, SeaErrorCode } from '@aquaculture/index';
import { I18nService, TranslationKey } from '@settings/index';
import { formatCoins, localText } from '../aqua-shared/aqua-format';

const ERROR_KEYS: Record<SeaErrorCode, TranslationKey> = {
  unknownTile: 'seaErr.unknownTile',
  unknownSpecies: 'seaErr.unknownSpecies',
  unknownSupply: 'seaErr.unknownSupply',
  notBuilt: 'seaErr.notBuilt',
  alreadyBuilt: 'seaErr.alreadyBuilt',
  occupied: 'seaErr.occupied',
  empty: 'seaErr.empty',
  level: 'seaErr.level',
  coins: 'seaErr.coins',
  quantity: 'seaErr.quantity',
  noJuveniles: 'seaErr.noJuveniles',
  noFeed: 'seaErr.noFeed',
  noMedicine: 'seaErr.noMedicine',
  noGear: 'seaErr.noGear',
  notHungry: 'seaErr.notHungry',
  noFeeding: 'seaErr.noFeeding',
  notReady: 'seaErr.notReady',
  notSick: 'seaErr.notSick',
  notNeeded: 'seaErr.notNeeded',
  installed: 'seaErr.installed',
  tankFull: 'seaErr.tankFull',
  maxLevel: 'seaErr.maxLevel',
  nothing: 'seaErr.nothing',
};

/** What to tell the player when a Sea bay action is refused. */
export function seaErrorText(error: SeaError, i18n: I18nService): string {
  const key = error.code === 'quantity' && error.need !== undefined ? 'seaErr.quantityMax' : ERROR_KEYS[error.code];
  const need = error.need === undefined ? '' : error.code === 'level' ? error.need : formatCoins(error.need, i18n);
  return i18n.t(key, { need });
}

/** A species' name in the language of the settings, or its id when the data no longer has it. */
export function speciesName(factory: SeafoodFactory, speciesId: string, i18n: I18nService): string {
  const species = factory.catalog.get(speciesId);
  return species ? localText(species.name, i18n) : speciesId;
}

/** What the simulation did, as a notice; null for what is shown on the tiles only (hunger). */
export function seaEventText(event: SeaEvent, factory: SeafoodFactory, i18n: I18nService): string | null {
  const name = speciesName(factory, event.speciesId, i18n);
  switch (event.type) {
    case 'hungry':
      return null;
    case 'ready':
      return i18n.t('seaEv.ready', { name });
    case 'fellSick':
      return i18n.t('seaEv.fellSick', { name });
    case 'molted':
      return i18n.t('seaEv.molted', { name });
    case 'died':
      return i18n.t('seaEv.died', { name, n: event.count });
    case 'batchLost':
      return i18n.t('seaEv.batchLost', { name });
    case 'fight':
      return i18n.t(event.killed ? 'seaEv.fightKilled' : 'seaEv.fight', { name });
    case 'spoiled':
      return i18n.t('seaEv.spoiled', { name });
  }
}
