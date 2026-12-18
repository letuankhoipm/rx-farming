import { AdjustPanelEvent, AdjustPanelStore, DEFAULT_ADJUST_TAB } from './adjust-panel.store';

describe('AdjustPanelStore', () => {
  let panel: AdjustPanelStore;
  let events: AdjustPanelEvent[];

  beforeEach(() => {
    panel = new AdjustPanelStore();
    events = [];
    panel.events$.subscribe((event) => events.push(event));
  });

  it('is closed at first, on the settings tab', () => {
    expect(panel.isOpen()).toBeFalse();
    expect(panel.activeTab()).toBe('settings');
    expect(DEFAULT_ADJUST_TAB).toBe('settings');
  });

  it('announces that it opened and that it closed, once each', () => {
    panel.open();
    panel.open();
    panel.close();
    panel.close();
    expect(events).toEqual([{ type: 'opened' }, { type: 'closed' }]);
  });

  it('toggles', () => {
    panel.toggle();
    expect(panel.isOpen()).toBeTrue();
    panel.toggle();
    expect(panel.isOpen()).toBeFalse();
  });

  it('opens on the settings tab each time, whatever tab it was left on', () => {
    panel.open();
    panel.selectTab('hotkeys');
    panel.close();
    panel.open();
    expect(panel.activeTab()).toBe('settings');
  });

  it('can open on a given tab', () => {
    panel.open('hotkeys');
    expect(panel.activeTab()).toBe('hotkeys');
  });
});
