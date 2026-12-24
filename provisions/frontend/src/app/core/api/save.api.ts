import { inject, Injectable } from '@angular/core';
import { CloudSaveData, CloudSaveResponse, PutSaveResponse, SAVE_ID_HEADER, SaveMode } from '@rxf/contracts';
import { ApiClient, ApiResponse } from './api-client';

/** The cloud save of the signed-in player (`/api/saves/:mode`). */
@Injectable({ providedIn: 'root' })
export class SaveApi {
  private readonly _api = inject(ApiClient);

  /** The save, or an `error` with status 404 when the player has none yet. */
  public get(mode: SaveMode): Promise<ApiResponse<CloudSaveResponse>> {
    return this._api.request<CloudSaveResponse>('GET', `/saves/${mode}`);
  }

  /**
   * Writes the save on top of revision `base` (`null`: the first save). 409 means another device wrote first; its body
   * is a `ConflictResponse`.
   */
  public put(
    mode: SaveMode,
    data: CloudSaveData,
    base: number | null,
    saveId: string,
    options: { keepalive?: boolean } = {},
  ): Promise<ApiResponse<PutSaveResponse>> {
    const precondition: Record<string, string> = base === null ? { 'if-none-match': '*' } : { 'if-match': String(base) };
    return this._api.request<PutSaveResponse>('PUT', `/saves/${mode}`, {
      body: data,
      headers: { ...precondition, [SAVE_ID_HEADER]: saveId },
      keepalive: options.keepalive,
    });
  }
}
