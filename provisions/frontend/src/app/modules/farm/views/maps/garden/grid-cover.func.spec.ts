import { RenderConfig } from '@render/config/render.config';
import { gridToCover } from '@modules/farm/views/maps/garden/grid-cover.func';
import { createProjection } from '@render/core/projection.func';

describe('gridToCover', () => {
  const { tileSize, isoSquash } = RenderConfig;

  [[1400, 900], [1920, 1080], [390, 844]].forEach(([width, height]) => {
    it(`isometric: every corner of a ${width} × ${height} view lies on the field, with no spare row`, () => {
      const grid = gridToCover({ width, height }, { ...RenderConfig, viewMode: 'isometric', defaultZoom: 1 });
      const cornersInside = (side: number) => {
        const projection = createProjection('isometric', side, side, tileSize, isoSquash);
        const { bounds } = projection;
        return [-1, 1].every((dx) =>
          [-1, 1].every((dy) => {
            const { x, y } = projection.toWorld(bounds.width / 2 + (dx * width) / 2, bounds.height / 2 + (dy * height) / 2);
            return x >= 0 && y >= 0 && x <= side * tileSize && y <= side * tileSize;
          }),
        );
      };
      expect(grid.width).toBe(grid.height);
      expect(cornersInside(grid.width)).toBeTrue();
      expect(cornersInside(grid.width - 1)).toBeFalse();
    });
  });

  it('flat: covers the view with whole tiles', () => {
    expect(gridToCover({ width: 640, height: 321 }, { ...RenderConfig, viewMode: 'flat', tileSize: 64, defaultZoom: 1 })).toEqual({ width: 10, height: 6 });
  });
});
