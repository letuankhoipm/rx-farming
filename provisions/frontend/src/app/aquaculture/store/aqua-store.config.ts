import { LocalText } from '../model/aquaculture.types';
import { AquaStoreView } from './aqua-store.types';

export interface AquaStoreConfig {
  /** Share of the price that goods not used (juveniles, seed stock, supplies) sell back for. */
  sellBackRate: number;
  /** Most packs of one good in the cart. */
  maxLineQty: number;
  /** Tabs in the order they are shown. */
  views: readonly AquaStoreView[];
  /** Name of the holding tank upgrade. */
  tankName: LocalText;
}

export const AQUA_STORE_CONFIG: AquaStoreConfig = {
  sellBackRate: 0.5,
  maxLineQty: 99,
  views: ['juveniles', 'feed', 'medicine', 'equipment', 'upgrades', 'sell'],
  tankName: { en: 'Bigger holding tank', vi: 'Bể giữ lớn hơn' },
};
