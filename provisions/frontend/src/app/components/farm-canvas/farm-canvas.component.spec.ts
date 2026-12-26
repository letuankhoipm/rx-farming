import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { createFixture } from '@farming/testing/farming-test-kit';
import { FarmRenderer } from '@render/index';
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

  describe('loading', () => {
    /** The renderer starts outside Angular's zone, so `whenStable` does not wait for it; fake async runs its promises. */
    const open = () => {
      const farm = createFixture({ width: 4, height: 4 });
      component.grid = farm.grid;
      component.registry = farm.registry;
      component.bus = farm.bus;
      fixture.detectChanges();
    };

    it('says it is ready when the renderer has loaded, and not before', fakeAsync(() => {
      let finish!: () => void;
      spyOn(FarmRenderer.prototype, 'init').and.returnValue(new Promise<void>((resolve) => (finish = resolve)));
      const ready = jasmine.createSpy('ready');
      component.ready.subscribe(ready);
      open();
      expect(ready).not.toHaveBeenCalled();
      finish();
      flushMicrotasks();
      expect(ready).toHaveBeenCalledTimes(1);
    }));

    it('says it failed when the renderer cannot start, and is not ready then', fakeAsync(() => {
      spyOn(FarmRenderer.prototype, 'init').and.rejectWith(new Error('no WebGL'));
      spyOn(console, 'error');
      const ready = jasmine.createSpy('ready');
      const failed = jasmine.createSpy('failed');
      component.ready.subscribe(ready);
      component.failed.subscribe(failed);
      open();
      flushMicrotasks();
      expect(failed).toHaveBeenCalledTimes(1);
      expect(ready).not.toHaveBeenCalled();
    }));

    it('says nothing when it is destroyed before the renderer has loaded', fakeAsync(() => {
      let finish!: () => void;
      spyOn(FarmRenderer.prototype, 'init').and.returnValue(new Promise<void>((resolve) => (finish = resolve)));
      const ready = jasmine.createSpy('ready');
      component.ready.subscribe(ready);
      open();
      fixture.destroy();
      finish();
      flushMicrotasks();
      expect(ready).not.toHaveBeenCalled();
    }));
  });

  describe('grab cursor', () => {
    const canvas = () => fixture.nativeElement.querySelector('.rxf--farm-canvas') as HTMLElement;
    const classes = () => ({ grab: canvas().classList.contains('rxf--grab'), grabbing: canvas().classList.contains('rxf--grabbing') });

    it('shows rxf--grab when cursor mode is active and not dragging', () => {
      component.grab = true;
      fixture.detectChanges();
      expect(classes()).toEqual({ grab: true, grabbing: false });
    });

    it('shows rxf--grabbing while a drag pans the view', () => {
      component.grab = true;
      component.isPanning.set(true);
      fixture.detectChanges();
      expect(classes()).toEqual({ grab: true, grabbing: true });
    });

    it('removes the grabbing class when the drag ends (pointer up, cancel or window blur all end it)', () => {
      component.grab = true;
      component.isPanning.set(true);
      fixture.detectChanges();
      component.isPanning.set(false);
      fixture.detectChanges();
      expect(classes()).toEqual({ grab: true, grabbing: false });
    });

    it('applies no grab classes outside cursor mode, even during a drag', () => {
      component.grab = false;
      component.isPanning.set(true);
      fixture.detectChanges();
      expect(classes()).toEqual({ grab: false, grabbing: false });
    });
  });

  describe('supply cursor', () => {
    const canvas = () => fixture.nativeElement.querySelector('.rxf--farm-canvas') as HTMLElement;

    it('turns the pointer into the picture of the supply in hand', () => {
      component.supplyCursor = '/assets/icons/supplies/fertilizer_npk.png';
      fixture.detectChanges();
      expect(canvas().classList).toContain('rxf--supply');
      expect(canvas().style.getPropertyValue('--rxf-supply-cursor')).toContain('/assets/icons/supplies/fertilizer_npk.png');
      expect(getComputedStyle(canvas()).cursor).toContain('fertilizer_npk.png');
    });

    it('leaves the pointer alone with no supply in hand', () => {
      fixture.detectChanges();
      expect(canvas().classList).not.toContain('rxf--supply');
      expect(canvas().style.getPropertyValue('--rxf-supply-cursor')).toBe('');
    });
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
