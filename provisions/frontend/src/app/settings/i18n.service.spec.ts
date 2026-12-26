import { TestBed } from '@angular/core/testing';
import { I18nService, translate } from './i18n.service';
import { EN } from './i18n/translations.en';

describe('I18nService', () => {
  it('gives the English text of a key', () => {
    expect(TestBed.inject(I18nService).t('panel.title')).toBe('Control panel');
  });

  it('fills placeholders and leaves an unknown one as written', () => {
    expect(translate('hotkeys.conflict', { key: 'W', action: 'Move the view up' })).toBe('W is already used by "Move the view up". Pick another key.');
    expect(translate('hotkeys.conflict', { key: 'W' })).toContain('{action}');
  });

  it('has only English text: no letter outside basic Latin, and nothing empty', () => {
    for (const [key, text] of Object.entries(EN)) {
      expect(text).withContext(key).toBeTruthy();
      expect(text.replace(/[…×↑↓←→]/g, '')).withContext(key).toMatch(/^[\x20-\x7e]+$/);
    }
  });
});
