import { describe, expect, it } from 'vitest';
import { AXE_TIERS, BOSSES, FRENZY_SWING_MULT, chopsPerSecond } from '../src/game/balance';
import { createPet } from '../src/game/pets';
import {
  FRENZY_CHOPS,
  FRENZY_SECONDS,
  FRENZY_WOOD_MULT,
  GOLDEN_MAX_SECONDS,
  GOLDEN_MIN_SECONDS,
  GOLDEN_WOOD_MULT,
  addFrenzyChop,
  bossUnlocked,
  claimImmortalMilestone,
  eventWood,
  immortalCores,
  immortalMaxHp,
  mergeAllPets,
  mergePets,
  nextGoldenDelay,
} from '../src/game/progression';
import { createInitialState } from '../src/game/state';
import type { Pet } from '../src/game/types';

function pet(id: string, species: Pet['species'], rarity: Pet['rarity']): Pet {
  return createPet(species, rarity, id);
}

describe('stage bosses', () => {
  it('lists one escalating boss for each of the seven stages', () => {
    expect(BOSSES).toHaveLength(7);
    expect(BOSSES.map((boss) => boss.name)).toEqual([
      'Moss Guardian',
      'Ironbark Golem',
      'Gilded Staglord',
      'Canyon Titan',
      'Frostfang Yeti',
      'Magma Behemoth',
      'Astral Warden',
    ]);
    for (let i = 1; i < BOSSES.length; i += 1) {
      expect(BOSSES[i].hp).toBeGreaterThan(BOSSES[i - 1].hp);
      expect(BOSSES[i].cores).toBeGreaterThan(BOSSES[i - 1].cores);
      expect(BOSSES[i].stage).toBe(i + 1);
    }
    const astralAxe = AXE_TIERS[AXE_TIERS.length - 1].coreCost;
    expect(BOSSES[3].cores).toBeGreaterThan(AXE_TIERS[4].coreCost);
    expect(BOSSES[4].cores).toBeGreaterThan(astralAxe);
    expect(BOSSES[6].cores).toBeGreaterThan(BOSSES[4].cores * 5);
  });

  it('opens a boss from the highest stage or the previous victory', () => {
    const state = createInitialState();
    expect(bossUnlocked(state, 0)).toBe(true);
    expect(bossUnlocked(state, 1)).toBe(false);
    state.bossesBeaten[0] = 1;
    expect(bossUnlocked(state, 1)).toBe(true);
    expect(bossUnlocked(state, 2)).toBe(false);
    state.unlockedRoomIndex = 6;
    expect(bossUnlocked(state, 2)).toBe(true);
    expect(bossUnlocked(state, 3)).toBe(false);
    state.unlockedRoomIndex = 20;
    expect(bossUnlocked(state, 6)).toBe(true);
  });
});

describe('pet merging', () => {
  it('fuses 3 of a kind into the next rarity and keeps an equipped result', () => {
    const state = createInitialState();
    const commons = [pet('a', 'owl', 'common'), pet('b', 'owl', 'common'), pet('c', 'owl', 'common')];
    state.pets = commons;
    state.equipped = ['b'];
    const before = commons[1].woodMult;
    const result = mergePets(state, 'owl', 'common');
    expect(result?.pet.rarity).toBe('rare');
    expect(result?.pet.species).toBe('owl');
    expect(result?.pet.woodMult).toBeGreaterThan(before);
    expect(result?.pet.damageMult).toBeGreaterThan(commons[1].damageMult);
    expect(state.pets).toHaveLength(1);
    expect(state.equipped).toEqual([result?.pet.id]);
    expect(state.pets.some((item) => item.id === 'b')).toBe(false);
  });

  it('merge all cascades stacks and leaves mythics alone', () => {
    const state = createInitialState();
    state.pets = [
      ...Array.from({ length: 9 }, (_, i) => pet(`c${i}`, 'fox', 'common')),
      pet('m', 'drake', 'mythic'),
    ];
    state.equipped = ['c0', 'm'];
    const results = mergeAllPets(state);
    expect(results.length).toBeGreaterThanOrEqual(4);
    expect(state.pets.filter((item) => item.species === 'fox' && item.rarity === 'epic')).toHaveLength(1);
    expect(state.pets.filter((item) => item.rarity === 'common')).toHaveLength(0);
    expect(state.pets.some((item) => item.id === 'm')).toBe(true);
    expect(state.equipped).toContain('m');
    expect(mergePets(state, 'drake', 'mythic')).toBeNull();
  });
});

describe('golden trees and frenzy', () => {
  it('pays 5× wood on a golden tree and waits 35–55 seconds', () => {
    expect(eventWood(100, { golden: true })).toBe(100 * GOLDEN_WOOD_MULT);
    expect(eventWood(100, { golden: true, frenzy: true })).toBe(100 * GOLDEN_WOOD_MULT * FRENZY_WOOD_MULT);
    expect(nextGoldenDelay(() => 0)).toBe(GOLDEN_MIN_SECONDS);
    expect(nextGoldenDelay(() => 1)).toBe(GOLDEN_MAX_SECONDS);
  });

  it('fills the frenzy meter, then grants 15s of 3× wood and faster swings', () => {
    let charge = 0;
    let started = false;
    for (let i = 0; i < FRENZY_CHOPS - 1; i += 1) {
      const step = addFrenzyChop(charge);
      charge = step.charge;
      started = step.started;
      expect(started).toBe(false);
    }
    const last = addFrenzyChop(charge);
    expect(last.started).toBe(true);
    expect(last.charge).toBe(0);
    expect(FRENZY_SECONDS).toBe(15);
    expect(eventWood(80, { frenzy: true })).toBe(80 * FRENZY_WOOD_MULT);
    const state = createInitialState();
    expect(chopsPerSecond(state, false, true) / chopsPerSecond(state, false, false)).toBeCloseTo(FRENZY_SWING_MULT, 6);
  });
});

describe('immortal milestones', () => {
  it('tiers up with more HP, cores, a wood jackpot, and a permanent 10% bonus', () => {
    const state = createInitialState();
    const before = state.wood;
    expect(immortalMaxHp(1)).toBe(1800);
    expect(immortalMaxHp(2)).toBeGreaterThan(immortalMaxHp(1));
    expect(immortalCores(3)).toBeGreaterThan(immortalCores(2));
    const payout = claimImmortalMilestone(state);
    expect(payout.tier).toBe(1);
    expect(payout.cores).toBe(immortalCores(1));
    expect(payout.wood).toBeGreaterThan(0);
    expect(state.wood).toBe(before + payout.wood);
    expect(state.malachite).toBe(payout.cores);
    expect(state.immortalTier).toBe(2);
    expect(state.immortalBonus).toBeCloseTo(0.1, 6);
    expect(payout.nextHp).toBe(immortalMaxHp(2));
    const second = claimImmortalMilestone(state);
    expect(second.cores).toBeGreaterThan(payout.cores);
    expect(state.immortalBonus).toBeCloseTo(0.2, 6);
    expect(state.immortalTier).toBe(3);
  });
});
