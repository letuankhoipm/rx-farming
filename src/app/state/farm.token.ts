import { inject, InjectionToken, isDevMode } from '@angular/core';
import { createDemoFarm, createDevFarm, DemoFarm } from '@modules/farm/views/maps/garden/demo-farm';
import { InventoryStore } from './inventory.store';

/** The farming domain of the running game. `PlotGrid` stays its only store of plots: never copy plots into a signal. */
export const FARM = new InjectionToken<DemoFarm>('FARM');

/** Dev mode starts with the crop samples on a field that fills the screen. */
export function createFarm(): DemoFarm {
  const inventory = inject(InventoryStore);
  return isDevMode() ? createDevFarm(inventory) : createDemoFarm({ inventory });
}
