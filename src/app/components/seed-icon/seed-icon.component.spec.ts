import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SeedIcon } from '@core/functions/seed-icon.func';
import { SeedIconComponent } from './seed-icon.component';

describe('SeedIconComponent', () => {
  let fixture: ComponentFixture<SeedIconComponent>;
  const base: SeedIcon = { form: 'tree', trunk: '#7a4a21', leaf: '#4f9d3a', leafLight: '#8fc07f', leafDark: '#397029', fruit: '#d63a2f', fruitShape: 'round' };

  const render = (icon: SeedIcon): SVGElement => {
    fixture.componentRef.setInput('icon', icon);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('svg') as SVGElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SeedIconComponent] }).compileComponents();
    fixture = TestBed.createComponent(SeedIconComponent);
  });

  it('draws a different picture for each plant form', () => {
    (['tree', 'fronds', 'bush', 'sprout'] as const).forEach((form) => {
      const svg = render({ ...base, form });

      expect(svg.getAttribute('data-form')).toBe(form);
      expect(svg.children.length).toBeGreaterThan(2);
    });
  });

  it('paints the plant with the colours it is given', () => {
    const svg = render(base);

    expect(svg.querySelector('rect')?.getAttribute('fill')).toBe('#7a4a21');
    expect(svg.querySelector('g[fill="#4f9d3a"]')).not.toBeNull();
    expect(svg.querySelector('g[fill="#d63a2f"]')).not.toBeNull();
  });

  it('leaves the fruit out when the plant has none', () => {
    const svg = render({ ...base, fruit: null });

    expect(svg.querySelector('g[fill="#d63a2f"]')).toBeNull();
  });

  it('draws banana-style crescents for a fronds plant with fruit', () => {
    const svg = render({ ...base, form: 'fronds', fruit: '#ffe135', fruitShape: 'crescent' });

    expect(svg.querySelectorAll('g[stroke="#ffe135"] path').length).toBe(3);
  });

  it('hides the picture from assistive tech', () => {
    expect(render(base).getAttribute('aria-hidden')).toBe('true');
  });
});
