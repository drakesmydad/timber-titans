import { describe, expect, it } from 'vitest';
import { formatNumber } from '../src/game/format';

describe('formatNumber', () => {
  it('formats the compact suffixes used on the HUD', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(1000)).toBe('1K');
    expect(formatNumber(1240)).toBe('1.24K');
    expect(formatNumber(1500)).toBe('1.5K');
    expect(formatNumber(4_800_000)).toBe('4.8M');
    expect(formatNumber(2_100_000_000)).toBe('2.1B');
    expect(formatNumber(1_500_000_000_000)).toBe('1.5T');
    expect(formatNumber(1_000_000_000_000_000)).toBe('1Qa');
  });

  it('rolls 999.5K-style rounding up into the next suffix', () => {
    expect(formatNumber(999_500)).toBe('1M');
    expect(formatNumber(999_999)).toBe('1M');
  });

  it('formats egg costs, rebirth crystals, and past-Dc values', () => {
    expect(formatNumber(1_429_074_355)).toBe('1.43B');
    expect(formatNumber(2_941_085_773_651)).toBe('2.94T');
    expect(formatNumber(1e33)).toBe('1Dc');
    expect(formatNumber(1.23e38)).toBe('1.23e38');
  });

  it('keeps a sign and rejects non-finite values', () => {
    expect(formatNumber(-1240)).toBe('-1.24K');
    expect(formatNumber(Number.NaN)).toBe('0');
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('0');
  });
});
