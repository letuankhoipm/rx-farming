import { createDemoFarm, restoreFarm, snapshotFarm } from '@modules/farm/views/maps/garden/demo-farm';

describe('house in the save of a game', () => {
  const quiet = { warn: () => undefined, error: () => undefined };

  it('is written with the save and read back by the demo farm', () => {
    const farm = createDemoFarm({ houseMovable: true });
    expect(farm.house.moveTo({ x: 3, y: 5 }).ok).toBeTrue();
    const save = JSON.parse(JSON.stringify(snapshotFarm(farm)));
    expect(save.house.origin).toEqual({ x: 3, y: 5 });

    const again = createDemoFarm({ houseMovable: true });
    expect(restoreFarm(again, save, quiet)).toBeTrue();
    expect(again.house.house!.origin).toEqual({ x: 3, y: 5 });
  });

  it('leaves the player house where the config puts it', () => {
    const demo = createDemoFarm({ houseMovable: true });
    demo.house.moveTo({ x: 3, y: 5 });
    const save = JSON.parse(JSON.stringify(snapshotFarm(demo)));
    const mine = createDemoFarm();
    restoreFarm(mine, save, quiet);
    expect(mine.house.house!.origin).not.toEqual({ x: 3, y: 5 });
  });

  it('loads an old save that has no house', () => {
    const farm = createDemoFarm({ houseMovable: true });
    const save = JSON.parse(JSON.stringify(snapshotFarm(farm)));
    delete save.house;
    const origin = { ...farm.house.house!.origin };
    expect(restoreFarm(farm, save, quiet)).toBeTrue();
    expect(farm.house.house!.origin).toEqual(origin);
  });
});
