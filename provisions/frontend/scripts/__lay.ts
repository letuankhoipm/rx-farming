import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { layoutCropSamples } from '../src/app/modules/farm/views/maps/garden/crop-samples';
const crops = new CropRegistry([...DEFAULT_CROPS]).all();
const many = [...crops, ...crops.map((c) => ({ ...c, id: c.id + '_2' }))];
console.log('one', layoutCropSamples(crops, { width: 1440, height: 900 }).zoom, 'many', layoutCropSamples(many, { width: 1440, height: 900 }).zoom);
