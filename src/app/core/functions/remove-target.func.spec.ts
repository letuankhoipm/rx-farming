import { createFixture } from '@farming/testing/farming-test-kit';
import { canRemove, removableTiles, removeTarget } from './remove-target.func';

describe('remove-target.func', () => {
  const setup = (energy = 1000) => {
    const f = createFixture({ energy });
    const seedItemId = f.registry.all()[0].seedItemId;
    const plant = (x: number, y: number) => {
      f.planting.till(x, y);
      f.inventory.add(seedItemId, 1);
      expect(f.planting.plant(x, y, seedItemId).ok).toBeTrue();
    };
    return { ...f, plant };
  };

  it('refuses an empty plot', () => {
    const { grid } = setup();
    expect(canRemove(grid, 0, 0)).toEqual({ ok: false, reason: 'EMPTY' });
    expect(canRemove(grid, 99, 99)).toEqual({ ok: false, reason: 'EMPTY' });
  });

  it('accepts a growing crop, a ripe one and a withered one', () => {
    const { grid, plant } = setup();
    plant(0, 0);
    plant(1, 0);
    grid.get(1, 0)!.crop!.withered = true;
    expect(canRemove(grid, 0, 0).ok).toBeTrue();
    expect(canRemove(grid, 1, 0).ok).toBeTrue();
  });

  it('never accepts a protected crop', () => {
    const { grid, plant } = setup();
    plant(0, 0);
    expect(canRemove(grid, 0, 0, { isProtected: () => true })).toEqual({ ok: false, reason: 'PROTECTED' });
  });

  it('lists the removable plots row by row, leaving out empty and protected ones', () => {
    const { grid, plant } = setup();
    plant(2, 1);
    plant(0, 0);
    plant(1, 0);
    const protectedCrop = grid.get(1, 0)!.crop;
    expect(removableTiles(grid)).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 1 }]);
    expect(removableTiles(grid, { isProtected: (c) => c === protectedCrop })).toEqual([{ x: 0, y: 0 }, { x: 2, y: 1 }]);
    expect(removableTiles(setup().grid)).toEqual([]);
  });

  it('removes exactly one crop and frees the plot', () => {
    const { grid, planting, plant } = setup();
    plant(0, 0);
    plant(1, 0);
    expect(removeTarget(planting, grid, 0, 0)).toEqual({ ok: true });
    expect(grid.get(0, 0)!.crop).toBeNull();
    expect(grid.get(0, 0)!.state).toBe('tilled');
    expect(grid.get(1, 0)!.crop).not.toBeNull();
  });

  it('changes nothing for an empty or protected target', () => {
    const { grid, planting, plant } = setup();
    plant(0, 0);
    expect(removeTarget(planting, grid, 3, 3)).toEqual({ ok: false, reason: 'EMPTY' });
    expect(removeTarget(planting, grid, 0, 0, { isProtected: () => true })).toEqual({ ok: false, reason: 'PROTECTED' });
    expect(grid.get(0, 0)!.crop).not.toBeNull();
  });

  it('reports the domain reason when removing fails, and changes nothing', () => {
    const { grid, planting, plant, stats } = setup();
    plant(0, 0);
    stats.spendEnergy(stats.energy);
    expect(removeTarget(planting, grid, 0, 0)).toEqual({ ok: false, reason: 'INSUFFICIENT_ENERGY' });
    expect(grid.get(0, 0)!.crop).not.toBeNull();
  });
});
