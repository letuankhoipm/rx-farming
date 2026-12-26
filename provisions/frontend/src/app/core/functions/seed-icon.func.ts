import { CropDefinition, FruitShape } from '@farming/index';
import { hslToHex, lerpColor } from '@core/graphics/color.func';
import { hashString } from '@core/graphics/seeded-random.func';

export type SeedIconForm = 'sprout' | 'tree' | 'fronds' | 'bush';

/** Everything an icon needs, derived from crop data so a new crop gets an icon with no extra work. */
export interface SeedIcon {
  /** Pixel-art picture, named after the crop id; the fields below draw the stand-in when the file is missing. */
  image: string;
  form: SeedIconForm;
  /** CSS colours (`#rrggbb`). */
  trunk: string;
  leaf: string;
  leafLight: string;
  leafDark: string;
  /** Ripe fruit colour, or null when the plant shows no fruit. */
  fruit: string | null;
  fruitShape: FruitShape;
}

const IMAGE_FOLDER = '/assets/icons/crops';
const SHADE = 0.28;
const LIGHT = 0.3;
const SPROUT_STEM = 0x3f8a2a;
const SPROUT_HUE_STEP = 40;
const HUE_DEGREES = 360;

export const cssColor = (value: number): string => `#${value.toString(16).padStart(6, '0')}`;

const palette = (leaf: number) => ({
  leaf: cssColor(leaf),
  leafLight: cssColor(lerpColor(leaf, 0xffffff, LIGHT)),
  leafDark: cssColor(lerpColor(leaf, 0x000000, SHADE)),
});

/** Icon for a crop: trees and plants mirror their in-game look, plain crops get the generic sprout used on the field. */
export function seedIcon(crop: Readonly<CropDefinition>): SeedIcon {
  const visual = crop.visual;
  const image = `${IMAGE_FOLDER}/${crop.id}.png`;
  if (!visual) {
    const hue = hashString(crop.id) % HUE_DEGREES;
    return {
      image,
      form: 'sprout',
      trunk: cssColor(SPROUT_STEM),
      ...palette(hslToHex(hue, 0.6, 0.5)),
      fruit: cssColor(hslToHex(hue + SPROUT_HUE_STEP, 0.8, 0.6)),
      fruitShape: 'round',
    };
  }

  const shape = visual.canopy.shape;
  return {
    image,
    form: shape === 'fronds' || shape === 'blades' ? 'fronds' : shape === 'bush' || shape === 'vines' ? 'bush' : 'tree',
    trunk: cssColor(visual.trunk.color),
    ...palette(visual.leaf?.color ?? visual.canopy.baseColor),
    fruit: visual.fruit ? cssColor(visual.fruit.ripeness.ripe) : null,
    fruitShape: visual.fruit?.shape ?? 'round',
  };
}
