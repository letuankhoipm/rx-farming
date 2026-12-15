import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedIcon } from '@core/functions/seed-icon.func';
import { SeedIconComponent } from './seed-icon.component';

describe('SeedIconComponent', () => {
  let fixture: ComponentFixture<SeedIconComponent>;
  const base: SeedIcon = { image: '/assets/icons/crops/apple_tree.png', form: 'tree', trunk: '#7a4a21', leaf: '#4f9d3a', leafLight: '#8fc07f', leafDark: '#397029', fruit: '#d63a2f', fruitShape: 'round' };

  const render = (icon: SeedIcon): HTMLImageElement => {
    fixture.componentRef.setInput('icon', icon);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('img') as HTMLImageElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeedIconComponent] }).compileComponents();
    fixture = TestBed.createComponent(SeedIconComponent);
  });

  it('shows the picture of the given crop', () => {
    expect(render(base).getAttribute('src')).toBe('/assets/icons/crops/apple_tree.png');
    expect(render({ ...base, image: '/assets/icons/crops/pear_tree.png' }).getAttribute('src')).toBe('/assets/icons/crops/pear_tree.png');
  });

  it('draws a fruit in the crop colours when the picture is missing, and recovers for the next crop', () => {
    render(base).dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('svg circle').getAttribute('fill')).toBe('#d63a2f');
    expect(render({ ...base, image: '/assets/icons/crops/pear_tree.png' })).not.toBeNull();
  });

  it('hides the picture from assistive tech', () => {
    expect(render(base).getAttribute('aria-hidden')).toBe('true');
  });
});
