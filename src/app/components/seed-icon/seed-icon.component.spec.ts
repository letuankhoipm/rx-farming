import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedIcon } from '@core/functions/seed-icon.func';
import { SeedIconComponent } from './seed-icon.component';

describe('SeedIconComponent', () => {
  let fixture: ComponentFixture<SeedIconComponent>;
  const base: SeedIcon = { form: 'tree', trunk: '#7a4a21', leaf: '#4f9d3a', leafLight: '#8fc07f', leafDark: '#397029', fruit: '#d63a2f', fruitShape: 'round' };

  const render = (icon: SeedIcon): HTMLImageElement => {
    fixture.componentRef.setInput('icon', icon);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('img') as HTMLImageElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeedIconComponent] }).compileComponents();
    fixture = TestBed.createComponent(SeedIconComponent);
  });

  it('uses the apple PNG image for each plant form', () => {
    (['tree', 'fronds', 'bush', 'sprout'] as const).forEach((form) => {
      const image = render({ ...base, form });

      expect(image.getAttribute('src')).toBe('/assets/icons/apple.png');
      expect(image.getAttribute('alt')).toBe('');
    });
  });

  it('hides the picture from assistive tech', () => {
    expect(render(base).getAttribute('aria-hidden')).toBe('true');
  });
});
