import { describe, expect, it } from 'vitest';
import { AXE_TIERS, axeMultiplier, resolveBossFight } from '../src/game/balance';
import { createInitialState, tryEvolveAxe } from '../src/game/state';

describe('boss rewards and axe evolution', () => {
  it('pays cores when damage clears the boss before the timer', () => {
    const win = resolveBossFight({
      dps: 100,
      burstDamage: 0,
      taps: 0,
      hp: 1000,
      duration: 30,
      baseCores: 8,
    });
    expect(win.win).toBe(true);
    expect(win.timeLeft).toBeCloseTo(20, 6);
    expect(win.cores).toBe(8 + Math.floor(20 / 5));
    expect(win.damage).toBe(3000);
  });

  it('pays nothing when the timer wins', () => {
    const loss = resolveBossFight({
      dps: 10,
      burstDamage: 50,
      taps: 2,
      hp: 10000,
      duration: 30,
      baseCores: 8,
    });
    expect(loss.win).toBe(false);
    expect(loss.cores).toBe(0);
    expect(loss.damage).toBe(10 * 30 + 100);
  });

  it('lets a burst skill finish a boss on its own', () => {
    const burst = resolveBossFight({
      dps: 0,
      burstDamage: 100,
      taps: 5,
      hp: 500,
      duration: 30,
      baseCores: 8,
    });
    expect(burst.win).toBe(true);
    expect(burst.cores).toBe(8 + Math.floor(30 / 5));
    expect(burst.timeLeft).toBe(30);
  });

  it('evolves the axe by spending malachite cores', () => {
    const state = createInitialState();
    state.malachite = 3;
    expect(tryEvolveAxe(state)).toEqual({ ok: false, reason: 'cores' });
    expect(state.axeTier).toBe(0);
    expect(state.malachite).toBe(3);

    state.malachite = AXE_TIERS[1].coreCost;
    const evolved = tryEvolveAxe(state);
    expect(evolved.ok).toBe(true);
    expect(state.axeTier).toBe(1);
    expect(state.malachite).toBe(0);
    expect(axeMultiplier(state.axeTier)).toBe(AXE_TIERS[1].multiplier);

    state.axeTier = AXE_TIERS.length - 1;
    state.malachite = 9999;
    expect(tryEvolveAxe(state)).toEqual({ ok: false, reason: 'pinnacle' });
  });
});
