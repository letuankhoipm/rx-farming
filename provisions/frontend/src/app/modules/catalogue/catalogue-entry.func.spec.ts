import { SEED_GROUPS, seedGroupOf } from '@core/functions/seed-group.func';
import { CropDefinition, CropRegistry, DEFAULT_CROPS, EnvironmentConfig, PestConfig, RawCropDefinition, SeasonConfig, StormConfig, WEATHERS } from '@farming/index';
import { BERRY } from '@farming/testing/farming-test-kit';
import { SHOP_CATALOG, ShopCatalog } from '@modules/shop/shop-catalog.func';
import { EN, VI } from '@settings/index';
import {
  buildAnimalGroups,
  buildCatalogue,
  buildItemGroups,
  buildPlantGroups,
  buildWeatherGroups,
  CatalogueEntry,
  CatalogueGroup,
  formatNumber,
  formatPercent,
  weatherChance,
} from './catalogue-entry.func';

const ALL_CROPS = new CropRegistry([...DEFAULT_CROPS]).all();

const crops = (...raw: RawCropDefinition[]): CropDefinition[] => new CropRegistry(raw).all();
const variant = (id: string, over: Partial<RawCropDefinition>): RawCropDefinition => ({ ...BERRY, id, displayName: `crop.${id}`, seedItemId: `${id}_seed`, harvestItemId: id, ...over });

const entriesOf = (groups: readonly CatalogueGroup[]): CatalogueEntry[] => groups.flatMap((group) => group.entries);
const facts = (entry: CatalogueEntry) => entry.sections.flatMap((section) => section.facts);
/** English value of the first fact with this English label, or undefined. */
const value = (entry: CatalogueEntry, label: string): string | undefined => facts(entry).find((fact) => fact.label.en === label)?.value.en;
const sectionTitles = (entry: CatalogueEntry): string[] => entry.sections.map((section) => section.title.en);
const entry = (groups: readonly CatalogueGroup[], key: string): CatalogueEntry => entriesOf(groups).find((e) => e.key === key)!;

describe('catalogue entries', () => {
  describe('plants', () => {
    it('lists every crop of the registry exactly once, in the group of the seed picker', () => {
      const groups = buildPlantGroups({ crops: ALL_CROPS });
      const ids = groups.flatMap((group) => group.entries.map((e) => ({ group: group.id, id: e.key.split(':')[2] })));
      expect(ids.map((x) => x.id).sort()).toEqual(ALL_CROPS.map((crop) => crop.id).sort());
      for (const { group, id } of ids) expect(group).toBe(seedGroupOf(ALL_CROPS.find((crop) => crop.id === id)!));
    });

    it('keeps the order of the seed picker groups and hides an empty group', () => {
      expect(buildPlantGroups({ crops: ALL_CROPS }).map((group) => group.id)).toEqual(SEED_GROUPS.map((group) => group.id));
      expect(buildPlantGroups({ crops: crops(BERRY) }).map((group) => group.id)).toEqual(['plant']);
      expect(buildPlantGroups({ crops: [] })).toEqual([]);
    });

    it('shows a crop added to the registry with no code change', () => {
      const groups = buildPlantGroups({ crops: crops(BERRY, variant('moonflower', {})) });
      expect(entriesOf(groups).map((e) => e.name.en)).toEqual(['Berry', 'Moonflower']);
    });

    it('lists the days of each stage, the total from growDaysOf, and Ripe for the last stage', () => {
      const berry = entriesOf(buildPlantGroups({ crops: crops(BERRY) }))[0];
      expect(value(berry, 'Seed')).toBe('1 day');
      expect(value(berry, 'Growing')).toBe('2 days');
      expect(value(berry, 'Mature')).toBe('Ripe');
      expect(value(berry, 'Total to ripe')).toBe('3 days');
      expect(berry.summary.en).toBe('Plant, ripe in 3 days');
    });

    it('shows regrow rows only for a crop that grows back', () => {
      const [berry, once] = entriesOf(buildPlantGroups({ crops: crops(BERRY, variant('once', { regrow: undefined })) }));
      expect(value(berry, 'Grows back')).toBe('2 days after each harvest');
      expect(value(berry, 'Harvests')).toBe('Up to 2');
      expect(value(once, 'Grows back')).toBeUndefined();
      expect(value(once, 'Harvests')).toBeUndefined();
    });

    it('shows clusters for a crop with a fruit set, and plain units otherwise', () => {
      const bunch = variant('bunch', { fruitSet: { min: 2, max: 5, perFruit: 10 }, yield: { min: 1, max: 1 } });
      const [berry, bunches] = entriesOf(buildPlantGroups({ crops: crops(BERRY, bunch) }));
      expect(value(berry, 'Per harvest')).toBe('1 unit');
      expect(value(bunches, 'Per harvest')).toBe('2–5 clusters × 10');
    });

    it("uses a crop's own storm death rate, else the storm's", () => {
      const tough = variant('tough', { stormDeathRate: { min: 0.05, max: 0.05 } });
      const [berry, sturdy] = entriesOf(buildPlantGroups({ crops: crops(BERRY, tough) }));
      expect(value(berry, 'Storm')).toBe(`${formatPercent(StormConfig.deathRate.min, 'en')}–${formatPercent(StormConfig.deathRate.max, 'en')} of this crop die`);
      expect(value(sturdy, 'Storm')).toBe('5% of this crop die');
    });

    it('shows the slower seasons only when the crop prefers some of its seasons, and death out of season when it has fewer than four', () => {
      const picky = variant('picky', { seasons: ['spring', 'summer', 'autumn', 'winter'], preferredSeasons: ['summer'] });
      const [berry, choosy] = entriesOf(buildPlantGroups({ crops: crops(BERRY, picky) }));
      expect(value(berry, 'Seasons')).toBe('Spring, Summer');
      expect(value(berry, 'Full speed in')).toBeUndefined();
      expect(value(berry, 'Out of season')).toBe('Dies when any other season begins');
      expect(value(choosy, 'Full speed in')).toBe('Summer');
      expect(value(choosy, 'In its other seasons')).toBe(`×${SeasonConfig.offSeasonGrowthRate} speed`);
      expect(value(choosy, 'Out of season')).toBeUndefined();
      expect(facts(choosy).find((f) => f.label.en === 'Seasons')!.icons!.map((icon) => icon.src)).toEqual([
        '/assets/icons/env/spring.png',
        '/assets/icons/env/summer.png',
        '/assets/icons/env/autumn.png',
        '/assets/icons/env/winter.png',
      ]);
    });

    it('gives a decoration no growth, harvest or risk rows', () => {
      const statue = entriesOf(buildPlantGroups({ crops: crops(variant('statue', { ornamental: true })) }))[0];
      expect(statue.key).toBe('plants:decor:statue');
      expect(sectionTitles(statue)).toEqual(['Decoration', 'Seasons', 'Market']);
      expect(value(statue, 'Harvest sells for')).toBeUndefined();
      expect(statue.summary.en).toBe('Decoration, planted fully grown');
    });

    it('takes the Vietnamese and Latin names and the prices from the shop catalogue', () => {
      const apple = entry(buildPlantGroups({ crops: ALL_CROPS }), 'plants:tree:apple_tree');
      expect(apple.name).toEqual({ en: 'Apple Tree', vi: SHOP_CATALOG.seeds['apple_tree'].vi! });
      expect(apple.latin).toBe('Malus domestica');
      expect(value(apple, 'Seed price')).toBe(`${SHOP_CATALOG.seeds['apple_tree'].price} denarius`);
    });

    it('uses the default seed price without a catalogue entry, the sell price list and the unlock level', () => {
      const berry = entriesOf(buildPlantGroups({ crops: crops(variant('rare', { requiredFarmingLevel: 4 })), sellPrices: { rare: 7 } }))[0];
      expect(value(berry, 'Seed price')).toBe('50 denarius');
      expect(value(berry, 'Harvest sells for')).toBe('7 denarius each');
      expect(value(berry, 'Unlocks at')).toBe('Level 4');
    });

    it('falls back to the drawn icon data for every crop picture', () => {
      for (const e of entriesOf(buildPlantGroups({ crops: ALL_CROPS }))) {
        expect(e.picture.kind).toBe('crop');
        if (e.picture.kind === 'crop') expect(e.picture.icon.image).toMatch(/^\/assets\/icons\/crops\/.+\.png$/);
      }
    });
  });

  describe('items', () => {
    const catalog: ShopCatalog = {
      ...SHOP_CATALOG,
      fertilizers: [{ id: 'dung', name: { en: 'Dung', vi: 'Phân' }, kind: 'speed', rate: 0.1, effect: { en: 'Grows faster', vi: 'Mọc nhanh' }, durationDays: 1, price: 9, color: '#123456' }],
      pesticides: [],
    };

    it('lists every fertilizer and pesticide of the shop, with no stock needed', () => {
      const groups = buildItemGroups();
      expect(groups.map((group) => group.id)).toEqual(['fertilizer', 'pesticide']);
      expect(groups[0].entries.length).toBe(SHOP_CATALOG.fertilizers.length);
      expect(groups[1].entries.length).toBe(SHOP_CATALOG.pesticides.length);
    });

    it('keeps both tabs when one has nothing, and draws a swatch when an item has no picture', () => {
      const groups = buildItemGroups({ shop: catalog });
      expect(groups.map((group) => group.entries.length)).toEqual([1, 0]);
      expect(groups[0].entries[0].picture).toEqual({ kind: 'swatch', color: '#123456' });
    });

    it('describes the effect, kind, duration and price of a fertilizer, and how to use it', () => {
      const dung = buildItemGroups({ shop: catalog })[0].entries[0];
      expect(value(dung, 'Effect')).toBe('Grows faster');
      expect(value(dung, 'Kind')).toBe('Faster growth');
      expect(value(dung, 'Lasts')).toBe('1 day');
      expect(value(dung, 'Shop price')).toBe('9 denarius');
      expect(value(dung, 'How to use')).toBe('Take it from the Inventory, then click a growing crop: one unit per crop');
      expect(dung.sections.flatMap((section) => section.facts).some((f) => ['Uses', 'Status'].includes(f.label.en))).toBeFalse();
    });

    it('tells how to use a pesticide, which acts at once and so has no duration', () => {
      const sulphur = buildItemGroups()[1].entries[0];
      expect(sulphur.picture).toEqual({ kind: 'image', src: '/assets/icons/supplies/pesticide_sulphur.png' });
      expect(value(sulphur, 'How to use')).toContain('Inventory');
      expect(sulphur.sections.flatMap((section) => section.facts).some((f) => f.label.en === 'Lasts')).toBeFalse();
    });
  });

  describe('weather', () => {
    const groups = buildWeatherGroups();

    it('lists the four seasons and the five weathers', () => {
      expect(groups.map((group) => group.id)).toEqual(['seasons', 'weather']);
      expect(groups[0].entries.map((e) => e.name.en)).toEqual(['Spring', 'Summer', 'Autumn', 'Winter']);
      expect(groups[1].entries.map((e) => e.key.split(':')[2])).toEqual([...WEATHERS]);
    });

    it('gives the calm weather what the other weathers leave, never less than nothing', () => {
      expect(weatherChance('rainy', 'spring')).toBeCloseTo(0.4);
      expect(weatherChance('sunny', 'spring')).toBeCloseTo(0.6);
      expect(weatherChance('snowy', 'spring')).toBe(0);
      const crowded = { ...SeasonConfig, seasons: { ...SeasonConfig.seasons, spring: { ...SeasonConfig.seasons.spring, weatherChances: { rainy: 0.7, stormy: 0.6 } } } };
      expect(weatherChance('sunny', 'spring', crowded)).toBe(0);
    });

    it('takes the numbers of a season from the config', () => {
      const spring = entry(groups, 'weather:seasons:spring');
      expect(spring.summary.en).toBe(`${SeasonConfig.daysPerSeason} days; crops grow ×${SeasonConfig.seasons.spring.growthRate}`);
      expect(value(spring, 'Growth')).toBe(`×${SeasonConfig.seasons.spring.growthRate} speed`);
      expect(value(spring, 'Rainy')).toBe('40% a day');
      expect(value(spring, 'Sunny')).toBe('60% a day');
    });

    it('says there are no pests in a season with pestRate 0', () => {
      expect(value(entry(groups, 'weather:seasons:winter'), 'Pests')).toBe('None: pests leave the field');
    });

    it('describes the heat of summer', () => {
      const heat = SeasonConfig.seasons.summer.heat!;
      expect(value(entry(groups, 'weather:seasons:summer'), 'Heat')).toBe(`Sunny days need ${heat.wateringsNeeded} waterings, else growth ×${heat.dryGrowthRate}`);
      expect(value(entry(groups, 'weather:weather:sunny'), 'Heat in Summer')).toBeDefined();
    });

    it('describes rain from the environment config', () => {
      const rainy = entry(groups, 'weather:weather:rainy');
      expect(value(rainy, 'Watering')).toBe(`Waters the field ×${EnvironmentConfig.rainWateringRate} as often; the watering timer pauses`);
      expect(value(rainy, 'Growth')).toBe(`A day with rain is worth ${EnvironmentConfig.rainGrowthDays} days of growth for watered crops`);
    });

    it('describes the storm from the storm config', () => {
      const stormy = entry(groups, 'weather:weather:stormy');
      expect(value(stormy, 'Lasts')).toBe(`${StormConfig.durationDays.min}–${StormConfig.durationDays.max} days`);
      expect(value(stormy, 'Losses')).toContain('of each crop type die');
      expect(value(stormy, 'Nets')).toContain(`${StormConfig.coverEnergyCost} energy`);
      expect(value(stormy, 'Watering')).toBeDefined();
    });

    it('says a weather with no rule of its own has no effect of its own', () => {
      expect(value(entry(groups, 'weather:weather:snowy'), 'Effect')).toBe('None of its own: the season sets how fast crops grow');
      expect(entry(groups, 'weather:weather:cloudy').summary.en).toBe('No effect of its own on crops');
    });

    it('says when each weather happens, and Never for one no season has', () => {
      expect(value(entry(groups, 'weather:weather:snowy'), 'Winter')).toBe('50% a day');
      const noStorms = { ...SeasonConfig, seasons: { ...SeasonConfig.seasons, autumn: { ...SeasonConfig.seasons.autumn, weatherChances: { rainy: 0.6 } } } };
      expect(value(entry(buildWeatherGroups({ seasons: noStorms }), 'weather:weather:stormy'), 'Seasons')).toBe('Never');
    });
  });

  describe('animals', () => {
    it('describes the pests from the pest config, with the chance of each season', () => {
      const pest = buildAnimalGroups()[0].entries[0];
      expect(pest.picture).toEqual({ kind: 'image', src: '/assets/icons/catalogue/pest.svg' });
      expect(value(pest, 'Growth')).toBe(`×${PestConfig.growthRate} speed`);
      expect(value(pest, 'Left alone')).toBe(`Withers after ${PestConfig.daysToWither} days`);
      expect(value(pest, 'Summer')).toBe(`${formatPercent(PestConfig.spawnChance * SeasonConfig.seasons.summer.pestRate, 'en')} a day`);
      expect(value(pest, 'Winter')).toBe('None: pests leave the field');
      expect(value(pest, 'Pesticide')).toBe('Sulphur dust: one unit per crop');
    });

    it('shows livestock as coming soon while there is none, and lists animals once there are', () => {
      expect(buildAnimalGroups()[1]).toEqual(jasmine.objectContaining({ id: 'livestock', comingSoon: true, entries: [] }));
      const cow = { id: 'cow', name: { en: 'Cow', vi: 'Bò' }, image: '/cow.png', summary: { en: 'Gives milk', vi: 'Cho sữa' } };
      const livestock = buildAnimalGroups({}, [cow])[1];
      expect(livestock.comingSoon).toBeFalse();
      expect(livestock.entries.map((e) => e.key)).toEqual(['animals:livestock:cow']);
    });
  });

  it('builds the whole book from the crops alone', () => {
    const book = buildCatalogue({ crops: ALL_CROPS });
    expect(Object.keys(book)).toEqual(['plants', 'items', 'weather', 'animals']);
    const keys = Object.values(book).flatMap((groups) => entriesOf(groups).map((e) => e.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('writes numbers the way each language does', () => {
    expect(formatNumber(1.5, 'en')).toBe('1.5');
    expect(formatNumber(1.5, 'vi')).toBe('1,5');
    expect(formatPercent(0.125, 'en')).toBe('12.5%');
    const spring = entry(buildWeatherGroups(), 'weather:seasons:spring');
    expect(value(spring, 'Growth')).toBe('×1.3 speed');
    expect(facts(spring).find((f) => f.label.en === 'Growth')!.value.vi).toBe('tốc độ ×1,3');
  });

  it('has every catalogue text in English and Vietnamese', () => {
    const keys = Object.keys(EN).filter((key) => key.startsWith('cat.') || key === 'action.tool.catalogue');
    expect(keys.length).toBeGreaterThan(100);
    for (const key of keys) expect(VI[key as keyof typeof VI]).withContext(key).toBeTruthy();
  });
});
