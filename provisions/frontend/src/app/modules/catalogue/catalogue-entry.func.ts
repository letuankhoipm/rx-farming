import { SEED_GROUPS, SeedGroupId, seedGroupOf } from '@core/functions/seed-group.func';
import { SeedIcon, seedIcon } from '@core/functions/seed-icon.func';
import { seedLabel } from '@core/functions/seed-option.func';
import {
  CropDefinition,
  EnvironmentConfig,
  EnvironmentConfigValues,
  PestConfig,
  PestConfigValues,
  Season,
  SeasonConfig,
  SeasonConfigValues,
  SEASONS,
  STORM_WEATHER,
  StormConfig,
  StormConfigValues,
  Weather,
  WEATHERS,
} from '@farming/index';
import { Localized } from '@interfaces/shop.types';
import { SUPPLY_TABS, SupplyTab } from '@modules/inventory/inventory-item.func';
import { DEFAULT_SEED_PRICE, growDaysOf, SHOP_CATALOG, ShopCatalog } from '@modules/shop/shop-catalog.func';
import { SELL_PRICES, sellPrice } from '@modules/warehouse/sell-price.config';
import { Language, translate, TranslationKey } from '@settings/index';

export type CatalogueTab = 'plants' | 'items' | 'weather' | 'animals';

/** Bookmark order of the book. */
export const CATALOGUE_TABS: readonly CatalogueTab[] = ['plants', 'items', 'weather', 'animals'];

export type CataloguePicture = { kind: 'crop'; icon: SeedIcon } | { kind: 'image'; src: string } | { kind: 'swatch'; color: string };

export interface CatalogueFactIcon {
  src: string;
  alt: Localized;
}

/** One line of a detail page: what it is about, and what the rules say. */
export interface CatalogueFact {
  label: Localized;
  value: Localized;
  /** Small pictures before the value, such as the icons of the seasons it names. */
  icons?: readonly CatalogueFactIcon[];
}

export interface CatalogueSection {
  title: Localized;
  facts: CatalogueFact[];
}

export interface CatalogueEntry {
  /** `<tab>:<group>:<id>`: unique in the whole book. */
  key: string;
  name: Localized;
  /** Latin name of a plant, when the shop catalogue has one. */
  latin?: string;
  picture: CataloguePicture;
  /** One line under the name. */
  summary: Localized;
  sections: CatalogueSection[];
}

/** A sub-tab of a tab. */
export interface CatalogueGroup {
  id: string;
  label: Localized;
  entries: CatalogueEntry[];
  /** Shown, with a "coming soon" page, even while it has no entry. */
  comingSoon?: boolean;
}

export type CatalogueBook = Readonly<Record<CatalogueTab, readonly CatalogueGroup[]>>;

/** Everything the book is written from; the configs default to the game's own. */
export interface CatalogueSources {
  crops: readonly CropDefinition[];
  shop?: ShopCatalog;
  seasons?: SeasonConfigValues;
  environment?: EnvironmentConfigValues;
  storm?: StormConfigValues;
  pests?: PestConfigValues;
  sellPrices?: Readonly<Record<string, number>>;
}

/** An animal of the livestock section; none exists yet, so adding one is a data change here. */
export interface LivestockEntry {
  id: string;
  name: Localized;
  image: string;
  summary: Localized;
}

// TODO(spec): livestock (cattle) comes with its own ticket; until then the section shows "coming soon".
export const LIVESTOCK: readonly LivestockEntry[] = [];

const LOCALE: Readonly<Record<Language, string>> = { en: 'en-US', vi: 'vi-VN' };
const ENV_ICONS = '/assets/icons/env';
const PEST_PICTURE = '/assets/icons/catalogue/pest.svg';

type Params = Record<string, string | number>;

/** A text in both languages; params may depend on the language, for numbers written the local way. */
function loc(key: TranslationKey, params?: Params | ((language: Language) => Params)): Localized {
  const text = (language: Language) => translate(key, typeof params === 'function' ? params(language) : params, language);
  return { en: text('en'), vi: text('vi') };
}

const same = (text: string): Localized => ({ en: text, vi: text });

/** A whole or decimal number in the language's own way (`1.5` / `1,5`). */
export function formatNumber(value: number, language: Language): string {
  return new Intl.NumberFormat(LOCALE[language], { maximumFractionDigits: 2 }).format(value);
}

/** A share 0..1 as a percentage (`0.125` → `12.5%`). */
export function formatPercent(rate: number, language: Language): string {
  return new Intl.NumberFormat(LOCALE[language], { style: 'percent', maximumFractionDigits: 1 }).format(rate);
}

/** `a–b`, or one number when both ends are the same. */
function range(min: number, max: number, format: (value: number) => string): string {
  return min === max ? format(min) : `${format(min)}–${format(max)}`;
}

const factor = (value: number) => (language: Language) => ({ rate: formatNumber(value, language) });

/** `1 day`, `3 days`, in the language's own words. */
const dayText = (n: number, language: Language): string => translate(n === 1 ? 'cat.val.day' : 'cat.val.days', { n: formatNumber(n, language) }, language);
const days = (n: number): Localized => ({ en: dayText(n, 'en'), vi: dayText(n, 'vi') });
const count = (n: number) => (language: Language) => ({ n: formatNumber(n, language) });

function fact(label: TranslationKey, value: Localized, icons?: readonly CatalogueFactIcon[]): CatalogueFact {
  return icons?.length ? { label: loc(label), value, icons } : { label: loc(label), value };
}

function section(title: TranslationKey, facts: CatalogueFact[]): CatalogueSection[] {
  return facts.length ? [{ title: loc(title), facts }] : [];
}

/** Joins texts of both languages with a comma. */
function joined(texts: readonly Localized[]): Localized {
  const join = (language: Language) => texts.map((text) => text[language]).join(', ');
  return { en: join('en'), vi: join('vi') };
}

export const seasonName = (season: Season): Localized => loc(`cat.season.${season}` as TranslationKey);
export const weatherName = (weather: Weather): Localized => loc(`cat.weather.${weather}` as TranslationKey);
const seasonIcon = (season: Season): CatalogueFactIcon => ({ src: `${ENV_ICONS}/${season}.png`, alt: seasonName(season) });
const weatherIcon = (weather: Weather): CatalogueFactIcon => ({ src: `${ENV_ICONS}/${weather}.png`, alt: weatherName(weather) });

/** Seasons in calendar order, whatever order the data lists them in. */
const inCalendarOrder = (seasons: readonly Season[]): Season[] => SEASONS.filter((season) => seasons.includes(season));

function seasonList(seasons: readonly Season[]): { value: Localized; icons: CatalogueFactIcon[] } {
  const ordered = inCalendarOrder(seasons);
  return { value: joined(ordered.map(seasonName)), icons: ordered.map(seasonIcon) };
}

const KNOWN_STAGES = new Set(['seed', 'sprout', 'growing', 'mature', 'sapling', 'young']);

/** Name of a growth stage: a known one is translated, a free-form one is written as in data. */
function stageName(name: string): Localized {
  return KNOWN_STAGES.has(name) ? loc(`cat.stage.${name}` as TranslationKey) : same(seedLabel(name));
}

const KNOWN_SUPPLY_KINDS = new Set(['speed', 'soil', 'yield', 'pest']);

function silver(price: number): Localized {
  return loc('cat.val.price', (language) => ({ n: formatNumber(price, language), currency: translate('cur.silver', undefined, language) }));
}

/** Plants: every crop in the seed picker's groups, empty groups left out. */
export function buildPlantGroups(sources: CatalogueSources): CatalogueGroup[] {
  return SEED_GROUPS.map((group) => ({
    id: group.id,
    label: loc(`cat.group.${group.id}` as TranslationKey),
    entries: sources.crops.filter((crop) => seedGroupOf(crop) === group.id).map((crop) => plantEntry(crop, group.id, sources)),
  })).filter((group) => group.entries.length > 0);
}

function plantEntry(crop: CropDefinition, group: SeedGroupId, sources: CatalogueSources): CatalogueEntry {
  const shop = (sources.shop ?? SHOP_CATALOG).seeds[crop.id] ?? {};
  const en = seedLabel(crop.displayName);
  const total = growDaysOf(crop.stages);
  const unlockLevel = shop.unlockLevel ?? crop.requiredFarmingLevel;
  const market = [
    fact('cat.fact.seedPrice', silver(shop.price ?? DEFAULT_SEED_PRICE)),
    ...(crop.ornamental ? [] : [fact('cat.fact.sellPrice', eachPrice(sellPrice(crop.harvestItemId, sources.sellPrices ?? SELL_PRICES)))]),
    ...(unlockLevel > 1 ? [fact('cat.fact.unlock', loc('cat.val.level', count(unlockLevel)))] : []),
  ];
  const seasons = seasonList(crop.seasons);

  return {
    key: `plants:${group}:${crop.id}`,
    name: { en, vi: shop.vi ?? en },
    ...(shop.latin ? { latin: shop.latin } : {}),
    picture: { kind: 'crop', icon: seedIcon(crop) },
    summary: crop.ornamental
      ? loc('cat.plant.summary.decor')
      : loc('cat.plant.summary', (language) => ({ group: translate(`cat.group.${group}` as TranslationKey, undefined, language), days: dayText(total, language) })),
    sections: crop.ornamental
      ? [
          ...section('cat.sec.decor', [
            fact('cat.fact.planting', loc('cat.val.decorPlanting')),
            fact('cat.fact.care', loc('cat.val.decorCare')),
            fact('cat.fact.moving', loc('cat.val.decorMoving')),
          ]),
          ...section('cat.sec.seasons', [fact('cat.fact.seasons', seasons.value, seasons.icons)]),
          ...section('cat.sec.market', market),
        ]
      : [
          ...section('cat.sec.growth', growthFacts(crop, total)),
          ...section('cat.sec.seasons', seasonFacts(crop, sources.seasons ?? SeasonConfig)),
          ...section('cat.sec.harvest', harvestFacts(crop)),
          ...section('cat.sec.market', market),
          ...section('cat.sec.risks', riskFacts(crop, sources)),
        ],
  };
}

function eachPrice(price: number): Localized {
  return loc('cat.val.each', (language) => ({ price: silver(price)[language] }));
}

function growthFacts(crop: CropDefinition, total: number): CatalogueFact[] {
  const last = crop.stages.length - 1;
  return [
    ...crop.stages.map((stage, index): CatalogueFact => ({
      label: stageName(stage.name),
      value: index === last ? loc('cat.val.ripe') : days(stage.daysRequired),
    })),
    fact('cat.fact.toRipe', days(total)),
    ...(crop.regrow ? [fact('cat.fact.regrow', loc('cat.val.regrow', (language) => ({ days: dayText(crop.regrow!.daysToRegrow, language) })))] : []),
    ...(crop.regrow?.maxHarvests ? [fact('cat.fact.maxHarvests', loc('cat.val.upTo', count(crop.regrow.maxHarvests)))] : []),
  ];
}

function seasonFacts(crop: CropDefinition, config: SeasonConfigValues): CatalogueFact[] {
  const grows = seasonList(crop.seasons);
  const preferred = crop.preferredSeasons?.filter((season) => crop.seasons.includes(season)) ?? [];
  const slower = preferred.length > 0 && preferred.length < crop.seasons.length;
  const best = seasonList(preferred);
  return [
    fact('cat.fact.seasons', grows.value, grows.icons),
    ...(slower ? [fact('cat.fact.preferred', best.value, best.icons), fact('cat.fact.offSeason', loc('cat.val.growthRate', factor(config.offSeasonGrowthRate)))] : []),
    ...(crop.seasons.length < SEASONS.length ? [fact('cat.fact.outOfSeason', loc('cat.val.diesOutOfSeason'))] : []),
  ];
}

function harvestFacts(crop: CropDefinition): CatalogueFact[] {
  const { fruitSet } = crop;
  const amount = fruitSet
    ? loc('cat.val.fruitSet', (language) => ({ range: range(fruitSet.min, fruitSet.max, (n) => formatNumber(n, language)), per: formatNumber(fruitSet.perFruit, language) }))
    : loc(crop.yield.max === 1 ? 'cat.val.unit' : 'cat.val.units', (language) => ({ range: range(crop.yield.min, crop.yield.max, (n) => formatNumber(n, language)) }));
  return [
    fact('cat.fact.harvestItem', same(seedLabel(crop.harvestItemId))),
    fact('cat.fact.yield', amount),
    ...(crop.xpOnHarvest > 0 ? [fact('cat.fact.xp', loc('cat.val.xp', count(crop.xpOnHarvest)))] : []),
  ];
}

function riskFacts(crop: CropDefinition, sources: CatalogueSources): CatalogueFact[] {
  const storm = crop.stormDeathRate ?? (sources.storm ?? StormConfig).deathRate;
  const pests = sources.pests ?? PestConfig;
  return [
    fact('cat.fact.storm', loc('cat.val.stormLossCrop', (language) => ({ range: range(storm.min, storm.max, (n) => formatPercent(n, language)) }))),
    fact(
      'cat.fact.pests',
      loc('cat.val.pestDamage', (language) => ({ rate: formatNumber(pests.growthRate, language), days: dayText(pests.daysToWither, language) })),
    ),
    fact('cat.fact.wither', loc('cat.val.wither', (language) => ({ days: dayText(crop.maxWitherDays, language) }))),
  ];
}

/** Items: every fertilizer and pesticide of the shop, in stock or not, both tabs always there. */
export function buildItemGroups(sources: Pick<CatalogueSources, 'shop'> = {}): CatalogueGroup[] {
  const catalog = sources.shop ?? SHOP_CATALOG;
  const entries: Record<SupplyTab, ShopCatalog['fertilizers']> = { fertilizer: catalog.fertilizers, pesticide: catalog.pesticides };
  return SUPPLY_TABS.map((tab) => ({
    id: tab,
    label: loc(`inv.tab.${tab}` as TranslationKey),
    entries: entries[tab].map((entry): CatalogueEntry => {
      const kind = entry.kind && KNOWN_SUPPLY_KINDS.has(entry.kind) ? loc(`cat.kind.${entry.kind}` as TranslationKey) : same(entry.kind ?? '');
      return {
        key: `items:${tab}:${entry.id}`,
        name: entry.name,
        picture: entry.image ? { kind: 'image', src: entry.image } : { kind: 'swatch', color: entry.color },
        summary: entry.effect,
        sections: [
          ...section('cat.sec.use', [
            fact('cat.fact.effect', entry.effect),
            ...(entry.kind ? [fact('cat.fact.kind', kind)] : []),
            ...(entry.durationDays !== undefined ? [fact('cat.fact.lasts', days(entry.durationDays))] : []),
            fact('cat.fact.howTo', loc(tab === 'fertilizer' ? 'cat.val.fertilizerHowTo' : 'cat.val.pesticideHowTo')),
          ]),
          ...section('cat.sec.market', [fact('cat.fact.shopPrice', silver(entry.price))]),
        ],
      };
    }),
  }));
}

/** Chance (0..1) of a weather on a day of a season; the calm weather takes what the others leave. */
export function weatherChance(weather: Weather, season: Season, config: SeasonConfigValues = SeasonConfig): number {
  const { weatherChances, calmWeather } = config.seasons[season];
  const listed = weatherChances[weather] ?? 0;
  if (weather !== calmWeather) return listed;
  const others = WEATHERS.filter((w) => w !== calmWeather).reduce((sum, w) => sum + (weatherChances[w] ?? 0), 0);
  return listed + Math.max(0, 1 - others);
}

/** Weather: the seasons, then the weathers, each with what the rules make it do. */
export function buildWeatherGroups(sources: Omit<CatalogueSources, 'crops'> = {}): CatalogueGroup[] {
  const seasons = sources.seasons ?? SeasonConfig;
  return [
    { id: 'seasons', label: loc('cat.group.seasons'), entries: SEASONS.map((season) => seasonEntry(season, seasons)) },
    { id: 'weather', label: loc('cat.group.weather'), entries: WEATHERS.map((weather) => weatherEntry(weather, sources)) },
  ];
}

function seasonEntry(season: Season, config: SeasonConfigValues): CatalogueEntry {
  const profile = config.seasons[season];
  const heat = profile.heat;
  const chances = WEATHERS.map((weather) => ({ weather, chance: weatherChance(weather, season, config) })).filter(({ chance }) => chance > 0);
  return {
    key: `weather:seasons:${season}`,
    name: seasonName(season),
    picture: { kind: 'image', src: `${ENV_ICONS}/${season}.png` },
    summary: loc('cat.season.summary', (language) => ({ days: dayText(config.daysPerSeason, language), rate: formatNumber(profile.growthRate, language) })),
    sections: [
      ...section('cat.sec.crops', [
        fact('cat.fact.length', days(config.daysPerSeason)),
        fact('cat.fact.growth', loc('cat.val.growthRate', factor(profile.growthRate))),
        fact('cat.fact.pestChance', profile.pestRate > 0 ? loc('cat.val.pestRate', factor(profile.pestRate)) : loc('cat.val.noPests')),
        ...(heat ? [fact('cat.fact.heat', heatText(heat.weathers, heat.wateringsNeeded, heat.dryGrowthRate), heat.weathers.map(weatherIcon))] : []),
      ]),
      ...section(
        'cat.sec.weatherChances',
        chances.map(({ weather, chance }) => ({ label: weatherName(weather), value: loc('cat.val.perDay', (language) => ({ pct: formatPercent(chance, language) })), icons: [weatherIcon(weather)] })),
      ),
    ],
  };
}

function heatText(weathers: readonly Weather[], waterings: number, dryRate: number): Localized {
  return loc('cat.val.heat', (language) => ({
    weathers: weathers.map((weather) => weatherName(weather)[language]).join(', '),
    n: formatNumber(waterings, language),
    rate: formatNumber(dryRate, language),
  }));
}

function weatherEntry(weather: Weather, sources: Omit<CatalogueSources, 'crops'>): CatalogueEntry {
  const seasons = sources.seasons ?? SeasonConfig;
  const environment = sources.environment ?? EnvironmentConfig;
  const storm = sources.storm ?? StormConfig;
  const isRain = environment.rainWeathers.includes(weather);
  const isStorm = weather === STORM_WEATHER;
  const hot = SEASONS.filter((season) => seasons.seasons[season].heat?.weathers.includes(weather));

  const effects: CatalogueFact[] = [];
  if (isRain) {
    effects.push(fact('cat.fact.watering', loc('cat.val.rainWatering', factor(environment.rainWateringRate))));
    effects.push(fact('cat.fact.growth', loc('cat.val.rainGrowth', (language) => ({ days: dayText(environment.rainGrowthDays, language) }))));
  }
  if (isStorm) {
    effects.push(fact('cat.fact.starts', loc('cat.val.stormStarts')));
    effects.push(fact('cat.fact.lasts', loc('cat.val.daysRange', (language) => ({ range: range(storm.durationDays.min, storm.durationDays.max, (n) => formatNumber(n, language)) }))));
    effects.push(fact('cat.fact.soil', loc('cat.val.flooded')));
    effects.push(fact('cat.fact.losses', loc('cat.val.stormLoss', (language) => ({ range: range(storm.deathRate.min, storm.deathRate.max, (n) => formatPercent(n, language)) }))));
    effects.push(fact('cat.fact.nets', loc('cat.val.nets', count(storm.coverEnergyCost))));
    effects.push(fact('cat.fact.decor', loc('cat.val.decorSafe')));
  }
  for (const season of hot) {
    const heat = seasons.seasons[season].heat!;
    effects.push({ label: loc('cat.val.heatIn', (language) => ({ season: seasonName(season)[language] })), value: heatText([weather], heat.wateringsNeeded, heat.dryGrowthRate), icons: [seasonIcon(season)] });
  }
  // TODO(spec): snow has no rule of its own yet; winter's growth rate is what slows crops down.
  if (effects.length === 0) effects.push(fact('cat.fact.effect', loc('cat.val.noEffect')));

  const when = SEASONS.map((season) => ({ season, chance: weatherChance(weather, season, seasons) })).filter(({ chance }) => chance > 0);
  return {
    key: `weather:weather:${weather}`,
    name: weatherName(weather),
    picture: { kind: 'image', src: `${ENV_ICONS}/${weather}.png` },
    summary: loc(isStorm ? 'cat.weather.summary.storm' : isRain ? 'cat.weather.summary.rain' : hot.length ? 'cat.weather.summary.heat' : 'cat.weather.summary.none'),
    sections: [
      ...section('cat.sec.effects', effects),
      ...section(
        'cat.sec.when',
        when.length
          ? when.map(({ season, chance }) => ({ label: seasonName(season), value: loc('cat.val.perDay', (language) => ({ pct: formatPercent(chance, language) })), icons: [seasonIcon(season)] }))
          : [fact('cat.fact.seasons', loc('cat.val.never'))],
      ),
    ],
  };
}

/**
 * Animals: the pests, then the livestock (coming soon while `LIVESTOCK` is empty).
 * TODO(spec): the game has one kind of pest; should worms and bugs become separate entries, with their own pictures?
 */
export function buildAnimalGroups(sources: Omit<CatalogueSources, 'crops'> = {}, livestock: readonly LivestockEntry[] = LIVESTOCK): CatalogueGroup[] {
  return [
    { id: 'pests', label: loc('cat.group.pests'), entries: [pestEntry(sources)] },
    {
      id: 'livestock',
      label: loc('cat.group.livestock'),
      comingSoon: livestock.length === 0,
      entries: livestock.map((animal) => ({ key: `animals:livestock:${animal.id}`, name: animal.name, picture: { kind: 'image', src: animal.image }, summary: animal.summary, sections: [] })),
    },
  ];
}

function pestEntry(sources: Omit<CatalogueSources, 'crops'>): CatalogueEntry {
  const pests = sources.pests ?? PestConfig;
  const seasons = sources.seasons ?? SeasonConfig;
  const pesticides = (sources.shop ?? SHOP_CATALOG).pesticides;
  return {
    key: 'animals:pests:pest',
    name: loc('cat.pest.name'),
    picture: { kind: 'image', src: PEST_PICTURE },
    summary: loc('cat.pest.summary'),
    sections: [
      ...section('cat.sec.damage', [
        fact('cat.fact.growth', loc('cat.val.growthRate', factor(pests.growthRate))),
        fact('cat.fact.witherPests', loc('cat.val.wither', (language) => ({ days: dayText(pests.daysToWither, language) }))),
        fact('cat.fact.decor', loc('cat.val.decorNoPests')),
      ]),
      ...section('cat.sec.when', [
        fact('cat.fact.dailyChance', loc('cat.val.pestBase', (language) => ({ pct: formatPercent(pests.spawnChance, language) }))),
        ...SEASONS.map((season): CatalogueFact => {
          const rate = seasons.seasons[season].pestRate;
          return {
            label: seasonName(season),
            value: rate > 0 ? loc('cat.val.perDay', (language) => ({ pct: formatPercent(Math.min(1, pests.spawnChance * rate), language) })) : loc('cat.val.noPests'),
            icons: [seasonIcon(season)],
          };
        }),
      ]),
      ...section('cat.sec.remedy', [
        fact('cat.fact.byHand', loc('cat.val.byHand', count(pests.removeEnergyCost))),
        ...(pesticides.length ? [fact('cat.fact.pesticide', loc('cat.val.pesticide', (language) => ({ names: pesticides.map((p) => p.name[language] || p.name.en).join(', ') })))] : []),
      ]),
    ],
  };
}

/** The whole book. */
export function buildCatalogue(sources: CatalogueSources): CatalogueBook {
  return {
    plants: buildPlantGroups(sources),
    items: buildItemGroups(sources),
    weather: buildWeatherGroups(sources),
    animals: buildAnimalGroups(sources),
  };
}
