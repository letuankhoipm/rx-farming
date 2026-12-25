import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeaFarmStore } from '@state/index';
import { MINUTE, richPlayer, seaProviders, stockShrimp, T0, TestClock } from '../testing/sea-bay-test-kit';
import { SeaGridComponent } from './sea-grid.component';

describe('SeaGridComponent', () => {
  let clock: TestClock;
  let fixture: ComponentFixture<SeaGridComponent>;
  let grid: SeaGridComponent;
  let sea: SeaFarmStore;

  const tileEl = (index: number): HTMLButtonElement => fixture.nativeElement.querySelector(`.rxf--sea-tile[data-tile="${index}"]`);
  const infoOf = (index: number): HTMLElement => tileEl(index).nextElementSibling as HTMLElement;

  function render(): void {
    fixture.componentRef.setInput('tiles', sea.tiles());
    fixture.detectChanges();
  }

  beforeEach(async () => {
    clock = { now: T0 };
    await TestBed.configureTestingModule({ declarations: [SeaGridComponent], providers: seaProviders(clock) }).compileComponents();
    sea = TestBed.inject(SeaFarmStore);
    richPlayer();
    fixture = TestBed.createComponent(SeaGridComponent);
    grid = fixture.componentInstance;
    fixture.componentRef.setInput('cols', sea.config.grid.cols);
    fixture.componentRef.setInput('rows', sea.config.grid.rows);
    fixture.componentRef.setInput('buildCost', 200);
    render();
  });

  it('lays the tiles out as isometric diamonds, as the farm does', () => {
    expect(fixture.nativeElement.querySelectorAll('.rxf--sea-tile').length).toBe(24);
    // 6 × 4 tiles at a 2:1 squash: the box is (6 + 4) wide for (6 + 4) / 2 high.
    expect(grid.ratio).toBe(2);
    // Tile (0, 0) hangs from the top; tile (1, 0) sits right and down of it, tile (0, 1) left and down.
    const origin = grid.places[0];
    const right = grid.places[1];
    const below = grid.places[6];
    expect(origin.top).toBe(0);
    expect(right.left).toBeGreaterThan(origin.left);
    expect(below.left).toBeLessThan(origin.left);
    expect(right.top).toBe(below.top);
    expect(right.depth).toBe(1);
  });

  it('shows locked tiles with what they cost, and empty ones as empty', () => {
    expect(tileEl(0).classList).toContain('rxf--sea-tile-locked');
    expect(tileEl(0).getAttribute('aria-label')).toBe('Tile 1, 1: not built. Build for 200 coins');
    expect(tileEl(7).getAttribute('aria-label')).toBe('Tile 2, 2: empty');
  });

  it('paints a net pen on built tiles and a marked slot of sea on the others', () => {
    const index = stockShrimp(sea, 40);
    render();
    expect(grid.penKind(sea.tiles()[0])).toBe('slot');
    const empty = sea.tiles().find((tile) => tile.built && !tile.species)!;
    expect(grid.penKind(empty)).toBe('empty');
    expect(grid.penKind(sea.tiles()[index])).toBe('stocked');
    expect(tileEl(index).style.getPropertyValue('--pen')).toMatch(/^url\("data:image\/png/);
    expect(tileEl(0).style.getPropertyValue('--pen')).not.toBe(tileEl(index).style.getPropertyValue('--pen'));
  });

  it('shows the species icon, the count and the growth of a stocked tile', () => {
    const index = stockShrimp(sea, 40);
    clock.now += 4 * MINUTE;
    sea.tick();
    render();
    expect(infoOf(index).querySelector<HTMLImageElement>('.rxf--sea-tile-icon')?.src).toMatch(/^data:image\/png/);
    expect(infoOf(index).querySelector('.rxf--sea-tile-count')?.textContent).toBe('40');
    const fill = infoOf(index).querySelector<HTMLElement>('.rxf--sea-tile-fill')!;
    expect(fill.style.width).toBe(`${Math.floor(sea.tile(index)!.growth * 100)}%`);
    expect(tileEl(index).getAttribute('aria-label')).toContain('40 Whiteleg shrimp');
  });

  it('shows the alerts of a tile: hungry, sick, ready, soft shell', () => {
    const index = stockShrimp(sea);
    const base = sea.tile(index)!;
    const alertOf = () => infoOf(index).querySelector('.rxf--sea-tile-alert')?.className ?? '';
    fixture.componentRef.setInput('tiles', sea.tiles().map((tile) => (tile.index === index ? { ...base, hungry: true } : tile)));
    fixture.detectChanges();
    expect(alertOf()).toContain('rxf--sea-alert-hungry');
    fixture.componentRef.setInput('tiles', sea.tiles().map((tile) => (tile.index === index ? { ...base, hungry: true, sick: true } : tile)));
    fixture.detectChanges();
    expect(alertOf()).toContain('rxf--sea-alert-sick');
    fixture.componentRef.setInput('tiles', sea.tiles().map((tile) => (tile.index === index ? { ...base, ready: true } : tile)));
    fixture.detectChanges();
    expect(alertOf()).toContain('rxf--sea-alert-ready');
    expect(tileEl(index).getAttribute('aria-label')).toContain('Ready to harvest');
    fixture.componentRef.setInput('tiles', sea.tiles().map((tile) => (tile.index === index ? { ...base, details: { softShell: true } } : tile)));
    fixture.detectChanges();
    expect(alertOf()).toContain('rxf--sea-alert-soft');
  });

  it('marks the tiles the tool in hand can and cannot be used on', () => {
    const index = stockShrimp(sea);
    fixture.componentRef.setInput('tool', 'stock');
    render();
    expect(tileEl(index).classList).toContain('rxf--sea-tile-invalid');
    const empty = sea.tiles().find((tile) => tile.status === 'empty')!.index;
    expect(tileEl(empty).classList).toContain('rxf--sea-tile-valid');
    expect(tileEl(0).classList).toContain('rxf--sea-tile-invalid');
    fixture.componentRef.setInput('tool', 'care');
    fixture.componentRef.setInput('careTool', 'shelter');
    render();
    expect(tileEl(index).classList).toContain('rxf--sea-tile-valid');
    fixture.componentRef.setInput('tool', null);
    render();
    expect(fixture.nativeElement.querySelector('.rxf--sea-tile-valid, .rxf--sea-tile-invalid')).toBeNull();
  });

  it('marks the tile picked and tells the page which tile was picked', () => {
    fixture.componentRef.setInput('selected', 8);
    render();
    expect(tileEl(8).classList).toContain('rxf--sea-tile-selected');
    spyOn(grid.picked, 'emit');
    tileEl(9).click();
    expect(grid.picked.emit).toHaveBeenCalledWith(9);
  });
});
