import { InjectionToken } from '@angular/core';

/** Told each time a local save was written. The game layout gives `CloudSaveService`; without it nothing listens. */
export interface LocalSaveListener {
  localSaved(saveKey: string): void;
}

export const LOCAL_SAVE_LISTENER = new InjectionToken<LocalSaveListener>('LOCAL_SAVE_LISTENER');
