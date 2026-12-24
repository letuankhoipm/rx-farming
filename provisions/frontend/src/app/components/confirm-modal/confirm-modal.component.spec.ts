import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConfirmModalComponent } from './confirm-modal.component';

describe('ConfirmModalComponent', () => {
  let fixture: ComponentFixture<ConfirmModalComponent>;
  let confirmed: number;
  let cancelled: number;
  const el = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [ConfirmModalComponent] }).compileComponents();
    fixture = TestBed.createComponent(ConfirmModalComponent);
    confirmed = cancelled = 0;
    fixture.componentInstance.confirmed.subscribe(() => confirmed++);
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    fixture.componentRef.setInput('title', 'Remove this plant?');
    fixture.componentRef.setInput('confirmLabel', 'Remove');
  });

  const open = () => {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  };

  it('shows nothing and ignores Escape while closed', () => {
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el('[role=alertdialog]')).toBeNull();
    expect(cancelled).toBe(0);
  });

  it('confirms only from the confirm button', () => {
    open();
    expect(el('.modal-title').textContent).toBe('Remove this plant?');
    expect(el('.btn-danger').textContent).toBe('Remove');
    el('.modal-content').click();
    expect([confirmed, cancelled]).toEqual([0, 0]);
    el('.btn-danger').click();
    expect([confirmed, cancelled]).toEqual([1, 0]);
  });

  it('cancels from Cancel, the close button, the backdrop and Escape', () => {
    open();
    el('.btn-light').click();
    el('.btn-close').click();
    el('[role=alertdialog]').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect([confirmed, cancelled]).toEqual([0, 4]);
  });
});
