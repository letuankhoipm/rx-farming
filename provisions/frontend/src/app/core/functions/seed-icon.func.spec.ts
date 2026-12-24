import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { cssColor, seedIcon } from './seed-icon.func';

describe('seed-icon.func', () => {
  const registry = new CropRegistry([...DEFAULT_CROPS]);
  const iconOf = (id: string) => seedIcon(registry.get(id)!);

  it('formats numeric colours as css hex', () => {
    expect(cssColor(0xff8c00)).toBe('#ff8c00');
    expect(cssColor(0x0000ff)).toBe('#0000ff');
  });

  it('points every crop at its own picture', () => {
    const images = registry.all().map((crop) => seedIcon(crop).image);

    expect(iconOf('pear_tree').image).toBe('/assets/icons/crops/pear_tree.png');
    expect(new Set(images).size).toBe(images.length);
  });

  it('gives round-canopy fruit trees the tree form with their fruit colour', () => {
    const icon = iconOf('apple_tree');

    expect(icon.form).toBe('tree');
    expect(icon.trunk).toBe('#7a4a21');
    expect(icon.leaf).toBe('#4f9d3a');
    expect(icon.fruit).toBe('#d63a2f');
    expect(icon.fruitShape).toBe('round');
  });

  it('gives the banana the fronds form with bunched fruit', () => {
    const icon = iconOf('banana_tree');

    expect(icon.form).toBe('fronds');
    expect(icon.fruitShape).toBe('bunch');
    expect(icon.fruit).toBe('#ffe135');
  });

  it('gives the rice plant the fronds form with a grain stalk', () => {
    const icon = iconOf('rice_plant');

    expect(icon.image).toBe('/assets/icons/crops/rice_plant.png');
    expect(icon.form).toBe('fronds');
    expect(icon.fruitShape).toBe('stalk');
  });

  it('gives the tomato plant the bush form', () => {
    const icon = iconOf('tomato_plant');

    expect(icon.form).toBe('bush');
    expect(icon.fruit).toBe('#e53935');
  });

  it('gives plain field crops a sprout icon with a stable colour per crop', () => {
    const plain = (id: string) => seedIcon({ ...registry.get('apple_tree')!, id, visual: undefined });
    const carrot = plain('carrot');

    expect(carrot.form).toBe('sprout');
    expect(carrot).toEqual(plain('carrot'));
    expect(carrot.leaf).not.toBe(plain('potato').leaf);
  });

  it('derives light and dark leaf shades from the base colour', () => {
    const icon = iconOf('orange_tree');

    expect(icon.leafLight).not.toBe(icon.leaf);
    expect(icon.leafDark).not.toBe(icon.leaf);
    expect(icon.fruit).toBe('#ff8c00');
  });

  it('has no fruit colour for a tree without fruit', () => {
    const plain = new CropRegistry([
      { id: 'plain', displayName: 'crop.plain', prototype: 'tree', seedItemId: 'plain_sapling', harvestItemId: 'wood', yield: { min: 1, max: 1 }, xpOnHarvest: 1 },
    ]).get('plain')!;

    expect(seedIcon(plain).fruit).toBeNull();
    expect(seedIcon(plain).form).toBe('tree');
  });
});
