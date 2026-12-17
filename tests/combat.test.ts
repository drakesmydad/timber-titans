import { describe, expect, it } from 'vitest';
import {
  axeMultiplier,
  bossDamage,
  chopsPerSecond,
  critChanceOf,
  critMultiplier,
  playerDps,
  prestigeFactor,
  strikeValue,
  woodGained,
} from '../src/game/balance';
import { createInitialState, grantWood, tryBuyStrength } from '../src/game/state';

describe('wood and damage', () => {
  it('scales a strike by tree yield, pet multipliers, and prestige', () => {
    const state = createInitialState();
    state.strength = 10;
    state.axeTier = 0;
    state.critPowerLevel = 0;
    state.skills.woodMult = 0;
    expect(strikeValue(state, 3, false)).toBe(30);
    expect(woodGained(state, 3, false)).toBe(30);
    expect(bossDamage(state, false)).toBe(10);

    state.pets = [
      {
        id: 'a',
        species: 'slime',
        rarity: 'common',
        woodMult: 2,
        damageMult: 4,
        critAdd: 0.05,
      },
    ];
    state.equipped = ['a'];
    state.skills.woodMult = 2;
    expect(prestigeFactor(state)).toBe(1.5);
    // 10 * axe1 * yield3 * wood2 * damage4 * prestige1.5
    expect(woodGained(state, 3, false)).toBe(360);
    expect(bossDamage(state, false)).toBe(120);
    expect(woodGained(state, 3, true) / woodGained(state, 3, false)).toBeCloseTo(critMultiplier(state), 6);
  });

  it('ignores pets equipped past the slot cap', () => {
    const state = createInitialState();
    state.strength = 10;
    state.skills.petSlot = 0;
    state.pets = [1, 2, 3, 4].map((n) => ({
      id: `p${n}`,
      species: 'drake' as const,
      rarity: 'mythic' as const,
      woodMult: 2,
      damageMult: 1,
      critAdd: 0,
    }));
    state.equipped = ['p1', 'p2', 'p3', 'p4'];
    // 3 slots * wood 2 = 8, fourth pet must not apply
    expect(woodGained(state, 1, false)).toBe(80);
  });

  it('raises swing rate and crit chance while the chop button is held', () => {
    const state = createInitialState();
    expect(chopsPerSecond(state, true)).toBeGreaterThan(chopsPerSecond(state, false));
    expect(critChanceOf(state, true)).toBeGreaterThan(critChanceOf(state, false));
    expect(playerDps(state, 1, true)).toBeGreaterThan(playerDps(state, 1, false));
  });

  it('spends wood on strength without touching lifetime wood', () => {
    const state = createInitialState();
    const before = state.lifetimeWood;
    grantWood(state, 50);
    expect(state.lifetimeWood).toBe(50);
    expect(tryBuyStrength(state)).toBe(true);
    expect(state.strength).toBe(31);
    expect(state.lifetimeWood).toBe(before + 50);
  });

  it('reads axe tier multipliers in order', () => {
    expect(axeMultiplier(0)).toBe(1);
    expect(axeMultiplier(1)).toBeGreaterThan(1);
    expect(axeMultiplier(5)).toBeGreaterThan(axeMultiplier(4));
    expect(axeMultiplier(99)).toBe(axeMultiplier(5));
  });
});
