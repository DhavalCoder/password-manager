import { describe, expect, it } from 'vitest';
import { DEFAULT_GENERATOR_OPTIONS, generatePassword } from '../passwordGenerator';

describe('generatePassword', () => {
  it('honours the requested length and clamps out-of-range values', () => {
    expect(generatePassword({ ...DEFAULT_GENERATOR_OPTIONS, length: 32 })).toHaveLength(32);
    expect(generatePassword({ ...DEFAULT_GENERATOR_OPTIONS, length: 2 })).toHaveLength(8);
    expect(generatePassword({ ...DEFAULT_GENERATOR_OPTIONS, length: 999 })).toHaveLength(128);
  });

  it('always includes every selected character set', () => {
    for (let i = 0; i < 200; i++) {
      const pw = generatePassword({ ...DEFAULT_GENERATOR_OPTIONS, length: 8 });
      expect(pw).toMatch(/[A-Z]/);
      expect(pw).toMatch(/[a-z]/);
      expect(pw).toMatch(/[0-9]/);
      expect(pw).toMatch(/[^A-Za-z0-9]/);
    }
  });

  it('only uses selected sets and can drop look-alikes', () => {
    const digits = generatePassword({ length: 64, uppercase: false, lowercase: false, numbers: true, symbols: false, avoidAmbiguous: true });
    expect(digits).toMatch(/^[2-9]+$/);
  });

  it('rejects an empty selection', () => {
    expect(() => generatePassword({ length: 16, uppercase: false, lowercase: false, numbers: false, symbols: false, avoidAmbiguous: false })).toThrow();
  });

  it('does not repeat itself', () => {
    const seen = new Set(Array.from({ length: 500 }, () => generatePassword(DEFAULT_GENERATOR_OPTIONS)));
    expect(seen.size).toBe(500);
  });
});
