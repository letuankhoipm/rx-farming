import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { TextureProvider } from '../assets/texture-provider';
import { appFontFamily } from '../util/app-font.func';

const PADDING = 8;
const LABEL_SIZE = 9;
const LABEL_HEIGHT = 12;
const BACKDROP = 0x222222;
const LABEL_COLOR = 0xffffff;
/** Keys with this prefix (fruit models) are shown a second time at `ZOOM`× so small art can be inspected. */
const ZOOMED_PREFIX = 'fruit_';
const ZOOM = 4;

/**
 * Dev-only: lays out every resolvable texture (16 soil masks, every crop stage, tall trees, fruit ...) with its key.
 * Rows are as tall as the tallest texture; fruit textures also appear at 4× so their pixel art can be checked.
 */
export function createTextureGallery(provider: TextureProvider<Texture>, viewWidth: number, tileSize: number): Container {
  const root = new Container();
  const keys = provider.keys();
  const tallest = keys.reduce((height, key) => Math.max(height, provider.get(key).height), tileSize);
  const cell = tallest + PADDING * 2;
  const labelWidth = (tileSize + PADDING * 2) * 2;
  const columns = Math.max(1, Math.floor(viewWidth / labelWidth));
  const rows = Math.ceil(keys.length / columns);

  const zoomed = keys.filter((key) => key.startsWith(ZOOMED_PREFIX));
  const zoomedCell = zoomed.reduce((height, key) => Math.max(height, provider.get(key).height * ZOOM), 0) + PADDING * 2;
  const zoomedColumns = Math.max(1, Math.floor(viewWidth / (tileSize * ZOOM + PADDING * 2)));
  const zoomedRows = Math.ceil(zoomed.length / zoomedColumns);
  const mainHeight = rows * (cell + LABEL_HEIGHT);

  root.addChild(
    new Graphics()
      .rect(0, 0, Math.max(columns * labelWidth, zoomedColumns * (tileSize * ZOOM + PADDING * 2)), mainHeight + zoomedRows * (zoomedCell + LABEL_HEIGHT))
      .fill(BACKDROP),
  );

  const addLabel = (key: string, x: number, y: number) => {
    const label = new Text({ text: key, style: { fontFamily: appFontFamily(), fontSize: LABEL_SIZE, fill: LABEL_COLOR } });
    label.position.set(x, y);
    root.addChild(label);
  };

  keys.forEach((key, i) => {
    const x = (i % columns) * labelWidth + PADDING;
    const y = Math.floor(i / columns) * (cell + LABEL_HEIGHT) + PADDING;
    const sprite = new Sprite(provider.get(key));
    sprite.position.set(x, y);
    root.addChild(sprite);
    addLabel(key, x, y + tallest + 2);
  });

  zoomed.forEach((key, i) => {
    const x = (i % zoomedColumns) * (tileSize * ZOOM + PADDING * 2) + PADDING;
    const y = mainHeight + Math.floor(i / zoomedColumns) * (zoomedCell + LABEL_HEIGHT) + PADDING;
    const sprite = new Sprite(provider.get(key));
    sprite.scale.set(ZOOM);
    sprite.position.set(x, y);
    root.addChild(sprite);
    addLabel(`${key} x${ZOOM}`, x, y + zoomedCell - PADDING);
  });
  return root;
}
