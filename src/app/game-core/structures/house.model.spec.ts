import { HOUSE_CONFIG } from './house.config';
import { createHouseEntity, houseDepth, houseTextureKey, isHiddenByHouse } from './house.model';

const house = createHouseEntity(HOUSE_CONFIG, { cols: 5, rows: 3 }, { x: 10, y: 10 }, { x: 2, y: 2 }, 'farmhouse');
const heightTiles = 2.5;

describe('house model', () => {
  it('names the sprite frames after the sheet, the skin and the layer', () => {
    expect(houseTextureKey(HOUSE_CONFIG, 'farmhouse', 'roof')).toBe('structure_house_farmhouse_roof');
    expect(house.layers.map((l) => l.textureKey)).toEqual(['structure_house_farmhouse_base', 'structure_house_farmhouse_glow', 'structure_house_farmhouse_roof']);
    expect(house.layers.filter((l) => l.fadeable).map((l) => l.id)).toEqual(['roof']);
  });

  it('sorts by the middle of the footprint', () => {
    expect(houseDepth(house)).toBe(10 + 10 + 4 - 1);
  });

  it('hides a walker behind the house (towards smaller x and y) and under the roof', () => {
    expect(isHiddenByHouse(house, { x: 11, y: 8 }, heightTiles)).toBeTrue();
    expect(isHiddenByHouse(house, { x: 9, y: 9 }, heightTiles)).toBeTrue();
    expect(isHiddenByHouse(house, { x: 11, y: 10 }, heightTiles)).toBeTrue();
  });

  it('does not hide a walker in front of the house or in its yard', () => {
    expect(isHiddenByHouse(house, { x: 12, y: 13 }, heightTiles)).toBeFalse();
    expect(isHiddenByHouse(house, { x: 12, y: 14 }, heightTiles)).toBeFalse();
    expect(isHiddenByHouse(house, { x: 16, y: 12 }, heightTiles)).toBeFalse();
  });

  it('does not hide a walker far away', () => {
    expect(isHiddenByHouse(house, { x: 0, y: 0 }, heightTiles)).toBeFalse();
    expect(isHiddenByHouse(house, { x: 30, y: 30 }, heightTiles)).toBeFalse();
  });
});
