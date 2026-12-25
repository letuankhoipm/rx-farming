import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SaveBadgeAction, SaveBadgeState, SaveSyncBadgeComponent } from './save-sync-badge.component';

describe('SaveSyncBadgeComponent', () => {
  let fixture: ComponentFixture<SaveSyncBadgeComponent>;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [SaveSyncBadgeComponent] });
    fixture = TestBed.createComponent(SaveSyncBadgeComponent);
    root = fixture.nativeElement;
  });

  const show = (state: SaveBadgeState) => {
    fixture.componentRef.setInput('state', state);
    fixture.detectChanges();
  };
  const text = () => root.querySelector('.rxf--save-sync-text')?.textContent?.trim();
  const button = () => root.querySelector<HTMLButtonElement>('.rxf--save-sync-button');

  it('shows nothing while nothing is synced', () => {
    show('off');
    expect(root.querySelector('.rxf--save-sync')).toBeNull();
  });

  it('says where the farm is, politely to screen readers', () => {
    show('saved');
    expect(text()).toBe('Saved online');
    expect(root.querySelector('[role="status"]')!.getAttribute('aria-live')).toBe('polite');
    expect(button()).toBeNull();
    show('saving');
    expect(text()).toBe('Saving…');
    show('offline');
    expect(text()).toBe('Offline: saved on this device');
    show('error');
    expect(text()).toBe('Could not save online');
  });

  it('edge case 2: after a conflict it says so and offers a reload', () => {
    const actions: SaveBadgeAction[] = [];
    fixture.componentInstance.action.subscribe((action) => actions.push(action));
    show('conflict');
    expect(text()).toBe('Changed on another device. Reload to continue.');
    button()!.click();
    expect(actions).toEqual(['reload']);
  });

  it('edge case 7: a lost session, and a guest, are offered to sign in', () => {
    const actions: SaveBadgeAction[] = [];
    fixture.componentInstance.action.subscribe((action) => actions.push(action));
    show('signedOut');
    expect(text()).toBe('Signed out: saved on this device');
    button()!.click();
    show('guest');
    expect(text()).toBe('Guest: saved on this device');
    button()!.click();
    expect(actions).toEqual(['signIn', 'signIn']);
  });
});
