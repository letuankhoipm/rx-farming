import { createFixture, FixtureOptions } from '@farming/testing/farming-test-kit';
import { Container, Texture } from 'pixi.js';
import { TextureProvider } from '@render/assets/texture-provider';
import { createRenderConfig, RenderConfigValues } from '@render/config/render.config';
import { createFarmState } from '@render/core/farm-state';
import { TweenManager } from '@render/core/tween-manager';
import { createProjection } from '@render/util/projection.func';
import { RenderContext } from '@render/layers/render-context';

/** Headless fixture: real domain state, Pixi display objects without a GPU (`Texture.WHITE` stands in for art). */
export function createLayerKit(options: FixtureOptions & { animations?: boolean; renderConfig?: Partial<RenderConfigValues> } = {}) {
  const { animations, renderConfig, ...fixtureOptions } = options;
  const farm = createFixture({ energy: 1_000_000_000, ...fixtureOptions });
  const tweens = new TweenManager(animations ?? false);
  const textures = new TextureProvider<Texture>(
    () => Texture.WHITE,
    () => undefined,
  );
  // Layer specs assert flat tile coordinates unless a spec opts into `viewMode: 'isometric'`.
  const config = createRenderConfig({ viewMode: 'flat', ...renderConfig });
  const ctx: RenderContext = {
    config,
    textures,
    tweens,
    state: createFarmState(farm.grid, farm.registry),
    projection: createProjection(config.viewMode, farm.grid.width, farm.grid.height, config.tileSize, config.isoSquash),
  };
  return { farm, tweens, textures, ctx, layer: () => new Container() };
}
