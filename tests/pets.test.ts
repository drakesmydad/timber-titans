import { describe, expect, it } from 'vitest';
import { crystalEggCost, equipSlots, woodEggCost } from '../src/game/balance';
import {
  EGG_WEIGHTS,
  createPet,
  eggWeightTotal,
  hatchPet,
  mulberry32,
  rarityAt,
  speciesAt,
  tryEquip,
} from '../src/game/pets';
import { createInitialState } from '../src/game/state';
import type { Rarity } from '../src/game/types';

describe('eggs and equip caps', () => {
  it('uses weight tables that sum to 1000', () => {
    expect(eggWeightTotal('wood')).toBe(1000);
    expect(eggWeightTotal('crystal')).toBe(1000);
    expect(EGG_WEIGHTS.wood.map((row) => row.weight)).toEqual([700, 220, 70, 9, 1]);
    expect(EGG_WEIGHTS.crystal.map((row) => row.weight)).toEqual([120, 280, 320, 200, 80]);
  });

  it('maps rolls onto rarities inside each bucket', () => {
    expect(rarityAt('wood', 0)).toBe('common');
    expect(rarityAt('wood', 0.5)).toBe('common');
    expect(rarityAt('wood', 0.75)).toBe('rare');
    expect(rarityAt('wood', 0.94)).toBe('epic');
    expect(rarityAt('wood', 0.993)).toBe('legendary');
    expect(rarityAt('wood', 0.9996)).toBe('mythic');

    expect(rarityAt('crystal', 0.05)).toBe('common');
    expect(rarityAt('crystal', 0.2)).toBe('rare');
    expect(rarityAt('crystal', 0.5)).toBe('epic');
    expect(rarityAt('crystal', 0.8)).toBe('legendary');
    expect(rarityAt('crystal', 0.97)).toBe('mythic');
  });

  it('tracks monte carlo rates for a seeded wood egg', () => {
    const rng = mulberry32(7);
    const counts: Record<Rarity, number> = { common: 0, rare: 0, epic: 0, legendary: 0, mythic: 0 };
    const n = 20000;
    for (let i = 0; i < n; i++) counts[rarityAt('wood', rng())] += 1;
    expect(counts.common / n).toBeGreaterThan(0.66);
    expect(counts.common / n).toBeLessThan(0.74);
    expect(counts.rare / n).toBeGreaterThan(0.18);
    expect(counts.rare / n).toBeLessThan(0.26);
    expect(counts.mythic / n).toBeLessThan(0.004);
  });

  it('picks species from the rarity pool', () => {
    expect(speciesAt('mythic', 0)).toBe('drake');
    expect(speciesAt('common', 0.9)).toBe('golem');
  });

  it('blocks a fourth pet until an extra slot is owned', () => {
    const state = createInitialState();
    state.pets = [1, 2, 3, 4, 5].map((n) => createPet('slime', 'common', `p${n}`));
    expect(equipSlots(state)).toBe(3);
    expect(tryEquip(state, 'p1')).toBe(true);
    expect(tryEquip(state, 'p2')).toBe(true);
    expect(tryEquip(state, 'p3')).toBe(true);
    expect(tryEquip(state, 'p4')).toBe(false);
    expect(state.equipped).toEqual(['p1', 'p2', 'p3']);
    state.skills.petSlot = 1;
    expect(equipSlots(state)).toBe(4);
    expect(tryEquip(state, 'p4')).toBe(true);
    expect(tryEquip(state, 'p5')).toBe(false);
  });

  it('spends wood or cores and auto-equips a hatch when a slot is open', () => {
    const state = createInitialState();
    const rolls = [0.01, 0.1];
    let i = 0;
    const pet = hatchPet(state, 'wood', () => rolls[i++]);
    expect(pet).not.toBeNull();
    expect(pet?.rarity).toBe('common');
    expect(state.wood).toBe(8000 - woodEggCost(0));
    expect(state.equipped).toEqual([pet?.id]);

    const broke = createInitialState();
    broke.wood = 10;
    expect(hatchPet(broke, 'wood', () => 0)).toBeNull();
    expect(broke.pets).toHaveLength(0);

    const rich = createInitialState();
    rich.malachite = crystalEggCost(0);
    const crystal = hatchPet(rich, 'crystal', () => 0.97);
    expect(crystal?.rarity).toBe('mythic');
    expect(rich.malachite).toBe(0);
  });
});
