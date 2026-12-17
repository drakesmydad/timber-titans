import { describe, expect, it } from 'vitest';
import { OFFLINE_CAP_SECONDS } from '../src/game/balance';
import { offlineGain, passiveWoodPerSecond } from '../src/game/offline';
import { createInitialState } from '../src/game/state';

describe('offline catch-up', () => {
  it('pays nothing without workers or elapsed time', () => {
    const state = createInitialState();
    expect(offlineGain(state, 3600)).toBe(0);
    state.workers = 2;
    expect(offlineGain(state, 0)).toBe(0);
    expect(offlineGain(state, -20)).toBe(0);
  });

  it('scales with time and caps at 8 hours', () => {
    const state = createInitialState();
    state.workers = 2;
    const perSecond = passiveWoodPerSecond(state);
    expect(perSecond).toBeGreaterThan(0);
    expect(offlineGain(state, 10)).toBeCloseTo(perSecond * 10, 6);
    expect(offlineGain(state, 20)).toBeCloseTo(offlineGain(state, 10) * 2, 6);
    const cap = offlineGain(state, OFFLINE_CAP_SECONDS);
    expect(cap).toBe(offlineGain(state, OFFLINE_CAP_SECONDS + 3600));
    expect(cap).toBe(offlineGain(state, 10 * 3600));
    expect(OFFLINE_CAP_SECONDS).toBe(8 * 3600);
  });

  it('counts equipped pet multipliers in the offline rate', () => {
    const plain = createInitialState();
    plain.workers = 1;
    const boosted = createInitialState();
    boosted.workers = 1;
    boosted.pets = [
      { id: 'a', species: 'owl', rarity: 'epic', woodMult: 2, damageMult: 2, critAdd: 0 },
    ];
    boosted.equipped = ['a'];
    expect(offlineGain(boosted, 100)).toBeGreaterThan(offlineGain(plain, 100) * 3);
  });
});
