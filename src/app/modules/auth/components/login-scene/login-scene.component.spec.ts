import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LoginSceneComponent } from './login-scene.component';

describe('LoginSceneComponent', () => {
  let fixture: ComponentFixture<LoginSceneComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [LoginSceneComponent] }).compileComponents();
    fixture = TestBed.createComponent(LoginSceneComponent);
    fixture.componentInstance.title = 'RxFarming';
    fixture.componentInstance.tagline = 'Plant. Grow. Harvest.';
    fixture.detectChanges();
    root = fixture.nativeElement;
  });

  it('writes the title and the tagline on the signboard', () => {
    expect(root.querySelector('.rxf--sign-title')!.textContent).toBe('RxFarming');
    expect(root.querySelector('.rxf--sign-tag')!.textContent).toBe('Plant. Grow. Harvest.');
  });

  it('leaves the tagline out when there is none', () => {
    fixture.componentRef.setInput('tagline', '');
    fixture.detectChanges();
    expect(root.querySelector('.rxf--sign-tag')).toBeNull();
  });

  it('is decoration: hidden from assistive technology and without a control', () => {
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelector('button, input, a')).toBeNull();
  });
});
