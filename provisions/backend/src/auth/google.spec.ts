import { describe, expect, it } from 'vitest';
import { farmerNameOf } from './google.js';

describe('farmerNameOf', () => {
  it('uses Google\'s name, trimmed', () => {
    expect(farmerNameOf({ name: '  Mai Tran  ', email: 'mai@gmail.example' })).toBe('Mai Tran');
  });

  it('cuts a long name to 24 characters without splitting a character', () => {
    expect(farmerNameOf({ name: '🌾'.repeat(30) })).toBe('🌾'.repeat(24));
  });

  it('falls back to the email before @, then to Farmer', () => {
    expect(farmerNameOf({ name: '   ', email: 'quiet.one@gmail.example' })).toBe('quiet.one');
    expect(farmerNameOf({})).toBe('Farmer');
  });
});
