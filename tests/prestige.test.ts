import { describe, expect, it } from 'vitest';
import {
  PRESTIGE_THRESHOLD,
  crystalsFromRun,
  equipSlots,
  rebirthStrength,
  strikeValue,
} from '../src/game/balance';
import { createPet } from '../src/game/pets';
import { buySkill, rebirth } from '../src/game/prestige';
import { createInitialState } from '../src/game/state';

describe('prestige crystals and the skill tree', () => {
  it('mints nothing under the threshold and scales above it', () => {
    expect(crystalsFromRun(0)).toBe(0);
    expect(crystalsFromRun(PRESTIGE_THRESHOLD - 1)).toBe(0);
    expect(crystalsFromRun(PRESTIGE_THRESHOLD)).toBe(3);
    expect(crystalsFromRun(PRESTIGE_THRESHOLD * 4)).toBe(
      Math.floor(Math.pow(4, 0.55) * 3),
    );
    let previous = 0;
    for (const wood of [0, 49_999, 50_000, 100_000, 200_000, 1_000_000, 10_000_000]) {
      const crystals = crystalsFromRun(wood);
      expect(crystals).toBeGreaterThanOrEqual(previous);
      previous = crystals;
    }
  });

  it('keeps axe, cores, pets, and skills through rebirth', () => {
    const state = createInitialState();
    const pet = createPet('drake', 'legendary', 'pet-1');
    state.pets = [pet];
    state.equipped = [pet.id];
    state.axeTier = 2;
    state.malachite = 11;
    state.lifetimeWood = 80_000;
    state.runWood = PRESTIGE_THRESHOLD;
    state.wood = 999;
    state.strength = 80;
    state.swingLevel = 4;
    state.workers = 3;

    const first = rebirth(state);
    expect(first).toEqual({ ok: true, gained: 3 });
    expect(state.prestigeCrystals).toBe(3);
    expect(state.wood).toBe(0);
    expect(state.runWood).toBe(0);
    expect(state.strength).toBe(rebirthStrength(state.skills));
    expect(state.swingLevel).toBe(0);
    expect(state.workers).toBe(0);
    expect(state.axeTier).toBe(2);
    expect(state.malachite).toBe(11);
    expect(state.pets[0].id).toBe('pet-1');
    expect(state.equipped).toEqual(['pet-1']);
    expect(state.lifetimeWood).toBe(80_000);

    expect(buySkill(state, 'startStrength')).toBe(true);
    expect(buySkill(state, 'woodMult')).toBe(true);
    expect(state.skills.startStrength).toBe(1);
    expect(state.skills.woodMult).toBe(1);
    expect(state.prestigeCrystals).toBe(1);

    state.runWood = PRESTIGE_THRESHOLD * 4;
    state.strength = 50;
    state.wood = 4000;
    state.workers = 2;
    const second = rebirth(state);
    expect(second.ok).toBe(true);
    expect(state.skills.startStrength).toBe(1);
    expect(state.skills.woodMult).toBe(1);
    expect(state.strength).toBe(12 + 6);
    expect(state.axeTier).toBe(2);
    expect(state.malachite).toBe(11);
    expect(state.pets).toHaveLength(1);
    expect(state.wood).toBe(0);
    expect(state.workers).toBe(0);
    expect(state.prestigeCrystals).toBe(1 + second.gained);
  });

  it('refuses rebirth below the threshold and applies wood skill after it persists', () => {
    const poor = createInitialState();
    poor.runWood = 1000;
    poor.strength = 40;
    expect(rebirth(poor)).toEqual({ ok: false, gained: 0 });
    expect(poor.strength).toBe(40);

    const state = createInitialState();
    state.strength = 10;
    state.skills.woodMult = 4;
    expect(strikeValue(state, 1, false)).toBe(10 * (1 + 4 * 0.25));
  });

  it('opens a fourth pet slot only after the skill is bought', () => {
    const state = createInitialState();
    state.prestigeCrystals = 4;
    expect(equipSlots(state)).toBe(3);
    expect(buySkill(state, 'petSlot')).toBe(true);
    expect(state.skills.petSlot).toBe(1);
    expect(equipSlots(state)).toBe(4);
    expect(state.prestigeCrystals).toBe(0);
  });
});
