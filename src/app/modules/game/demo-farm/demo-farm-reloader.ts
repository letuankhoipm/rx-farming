import { Injectable } from '@angular/core';

/** Restarts the demo farm by loading the page again: the game, its stores and its renderer start from storage. */
@Injectable({ providedIn: 'root' })
export class DemoFarmReloader {
  public reload(): void {
    location.reload();
  }
}
