import { inject, InjectionToken } from '@angular/core';
import { createDemoFarm, DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { InventoryStore } from './inventory.store';

/** The farming domain of the running game. `PlotGrid` stays its only store of plots: never copy plots into a signal. */
export const FARM = new InjectionToken<DemoFarm>('FARM');

/** An empty field to start from, in dev and production alike. */
export function createFarm(): DemoFarm {
  return createDemoFarm({ inventory: inject(InventoryStore) });
}
