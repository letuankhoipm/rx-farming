import { ComponentFixture, TestBed } from '@angular/core/testing';
import { createFixture } from '@farming/testing/farming-test-kit';
import { FarmCanvasComponent } from './farm-canvas.component';

describe('FarmCanvasComponent', () => {
  let fixture: ComponentFixture<FarmCanvasComponent>;
  let component: FarmCanvasComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [FarmCanvasComponent] }).compileComponents();
    fixture = TestBed.createComponent(FarmCanvasComponent);
    component = fixture.componentInstance;
  });

  it('should create without inputs and not start a renderer', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
    expect(component.renderer).toBeNull();
  });

  it('destroys the renderer on teardown', () => {
    const farm = createFixture({ width: 4, height: 4 });
    component.grid = farm.grid;
    component.registry = farm.registry;
    component.bus = farm.bus;
    fixture.detectChanges();
    expect(component.renderer).not.toBeNull();
    fixture.destroy();
    expect(component.renderer).toBeNull();
    expect(component.destroyed).toBeTrue();
  });
});
