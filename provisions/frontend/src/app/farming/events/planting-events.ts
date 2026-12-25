import { Season, Weather } from '../model/types';

export type PlantingEvent =
  | { type: 'TileTilled'; x: number; y: number }
  | { type: 'CropPlanted'; x: number; y: number; cropId: string }
  | { type: 'PlotWatered'; x: number; y: number }
  | { type: 'CropStageAdvanced'; x: number; y: number; cropId: string; newStageIndex: number }
  | { type: 'CropWithered'; x: number; y: number; cropId: string; reason: WitherReason }
  | { type: 'CropHarvested'; x: number; y: number; cropId: string; itemId: string; quantity: number; xp: number }
  | { type: 'CropCleared'; x: number; y: number; cropId: string }
  /** An ornamental moved from (`fromX`, `fromY`) to (`x`, `y`). */
  | { type: 'CropMoved'; fromX: number; fromY: number; x: number; y: number; cropId: string }
  | { type: 'DayEnded'; day: number; season: Season; seasonChanged: boolean }
  | { type: 'WeatherChanged'; weather: Weather; previous: Weather }
  | { type: 'StormStarted'; day: number; days: number }
  | { type: 'StormEnded'; day: number }
  /** A new day began, after everything of the day before is settled (`SeasonManager`). */
  | { type: 'DayChanged'; day: number; season: Season; dayInSeason: number }
  /** A new season began; follows its `DayChanged`. */
  | { type: 'SeasonChanged'; season: Season; previous: Season }
  | { type: 'PestsAppeared'; x: number; y: number; cropId: string }
  | { type: 'PestsRemoved'; x: number; y: number; cropId: string }
  | { type: 'CropFertilized'; x: number; y: number; cropId: string; itemId: string }
  | { type: 'FertilizerWornOff'; x: number; y: number; cropId: string; itemId: string }
  | { type: 'CropCovered'; x: number; y: number; cropId: string }
  | { type: 'CropUncovered'; x: number; y: number; cropId: string }
  /** A block of land opened (`PlotBlockService.unlockPlotBlock`): its tiles can be used. */
  | { type: 'PlotBlockUnlocked'; blockId: string; col: number; row: number }
  /** Dev tools only: a block was closed again. */
  | { type: 'PlotBlockLocked'; blockId: string; col: number; row: number };

/** String union so more reasons can be added without changing consumers' structure (§12). */
export type WitherReason = 'drought' | 'season' | 'storm' | 'pest';

export type PlantingEventName = PlantingEvent['type'];
export type PlantingEventOf<K extends PlantingEventName> = Extract<PlantingEvent, { type: K }>;

export interface EventBus {
  emit(event: PlantingEvent): void;
  /** Returns an unsubscribe function. */
  on<K extends PlantingEventName>(name: K, handler: (event: PlantingEventOf<K>) => void): () => void;
}

export class SimpleEventBus implements EventBus {
  private readonly _handlers = new Map<PlantingEventName, Set<(event: any) => void>>();

  public emit(event: PlantingEvent): void {
    this._handlers.get(event.type)?.forEach((handler) => handler(event));
  }

  public on<K extends PlantingEventName>(name: K, handler: (event: PlantingEventOf<K>) => void): () => void {
    const handlers = this._handlers.get(name) ?? new Set();
    handlers.add(handler);
    this._handlers.set(name, handlers);
    return () => {
      handlers.delete(handler);
    };
  }
}
