import { Assets, Spritesheet, Texture } from 'pixi.js';

export interface AssetManifest {
  /** URLs of spritesheet JSON files; frame names are the texture keys. */
  atlases?: string[];
}

export type RegisterTexture = (key: string, texture: Texture) => void;

export const DEFAULT_MANIFEST_URL = 'assets/manifest.json';

/** Loads optional atlases listed in the manifest; any missing file or bad data is skipped silently. */
export class AtlasLoader {
  private readonly _loaded: string[] = [];

  constructor(private readonly _pixelArt: boolean) {}

  /** Returns the number of frames registered. */
  public async load(manifestUrl: string, register: RegisterTexture): Promise<number> {
    const manifest = await this._fetchManifest(manifestUrl);
    let count = 0;
    for (const url of manifest.atlases ?? []) {
      try {
        const sheet = await Assets.load<Spritesheet>(url);
        this._loaded.push(url);
        for (const [key, texture] of Object.entries(sheet.textures)) {
          if (this._pixelArt) texture.source.scaleMode = 'nearest';
          register(key, texture);
          count++;
        }
      } catch {
        // Missing or malformed atlas: fall back to placeholders.
      }
    }
    return count;
  }

  public async unload(): Promise<void> {
    const urls = this._loaded.splice(0);
    await Promise.all(urls.map((url) => Assets.unload(url).catch(() => undefined)));
  }

  private async _fetchManifest(url: string): Promise<AssetManifest> {
    try {
      const response = await fetch(url);
      if (!response.ok) return {};
      const data: unknown = await response.json();
      return isManifest(data) ? data : {};
    } catch {
      return {};
    }
  }
}

function isManifest(data: unknown): data is AssetManifest {
  const atlases = (data as AssetManifest | null)?.atlases;
  return atlases === undefined || (Array.isArray(atlases) && atlases.every((a) => typeof a === 'string'));
}
