import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SoundToggleComponent } from './sound-toggle.component';

describe('SoundToggleComponent', () => {
  let fixture: ComponentFixture<SoundToggleComponent>;
  const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('button');

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [SoundToggleComponent] }).compileComponents();
    fixture = TestBed.createComponent(SoundToggleComponent);
  });

  it('says whether the sound is on, and asks to switch it', () => {
    const toggled = jasmine.createSpy('toggled');
    fixture.componentInstance.toggled.subscribe(toggled);
    fixture.componentRef.setInput('muted', false);
    fixture.detectChanges();
    expect(button().getAttribute('aria-pressed')).toBe('true');
    button().click();
    expect(toggled).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('muted', true);
    fixture.detectChanges();
    expect(button().getAttribute('aria-pressed')).toBe('false');
    expect(button().title).toBe('Sound off');
  });
});
