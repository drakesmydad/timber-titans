import { crystalEggCost, equipSlots, woodEggCost } from './balance';
import type { EggKind, GameState, Pet, Rarity, Species } from './types';

export const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

export const SPECIES_LABEL: Record<Species, string> = {
  slime: 'Forest Slime',
  golem: 'Moss Golem',
  fox: 'Ember Fox',
  owl: 'Crystal Owl',
  drake: 'Astral Drake',
};

export const EGG_WEIGHTS: Record<EggKind, { rarity: Rarity; weight: number }[]> = {
  wood: [
    { rarity: 'common', weight: 700 },
    { rarity: 'rare', weight: 220 },
    { rarity: 'epic', weight: 70 },
    { rarity: 'legendary', weight: 9 },
    { rarity: 'mythic', weight: 1 },
  ],
  crystal: [
    { rarity: 'common', weight: 120 },
    { rarity: 'rare', weight: 280 },
    { rarity: 'epic', weight: 320 },
    { rarity: 'legendary', weight: 200 },
    { rarity: 'mythic', weight: 80 },
  ],
};

const SPECIES_POOL: Record<Rarity, Species[]> = {
  common: ['slime', 'slime', 'golem'],
  rare: ['golem', 'fox', 'slime'],
  epic: ['fox', 'owl', 'golem'],
  legendary: ['owl', 'drake', 'fox'],
  mythic: ['drake', 'drake', 'owl'],
};

const RARITY_STATS: Record<Rarity, { wood: number; damage: number; crit: number }> = {
  common: { wood: 1.12, damage: 1.08, crit: 0 },
  rare: { wood: 1.28, damage: 1.22, crit: 0.01 },
  epic: { wood: 1.55, damage: 1.45, crit: 0.02 },
  legendary: { wood: 2.05, damage: 1.85, crit: 0.04 },
  mythic: { wood: 2.8, damage: 2.5, crit: 0.07 },
};

const SPECIES_MOD: Record<Species, { wood: number; damage: number; crit: number }> = {
  slime: { wood: 1.12, damage: 1, crit: 0 },
  golem: { wood: 1, damage: 1.15, crit: 0 },
  fox: { wood: 1.04, damage: 1.06, crit: 0.02 },
  owl: { wood: 1.1, damage: 1.08, crit: 0.015 },
  drake: { wood: 1.15, damage: 1.18, crit: 0.03 },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function eggWeightTotal(egg: EggKind): number {
  return EGG_WEIGHTS[egg].reduce((sum, row) => sum + row.weight, 0);
}

/** `roll` is in [0, 1). Weights are applied on a 0–total line. */
export function rarityAt(egg: EggKind, roll: number): Rarity {
  const table = EGG_WEIGHTS[egg];
  const total = eggWeightTotal(egg);
  let x = Math.min(0.999999, Math.max(0, roll)) * total;
  for (const row of table) {
    x -= row.weight;
    if (x < 0) return row.rarity;
  }
  return table[table.length - 1].rarity;
}

export function speciesAt(rarity: Rarity, roll: number): Species {
  const pool = SPECIES_POOL[rarity];
  const index = Math.min(pool.length - 1, Math.floor(Math.max(0, roll) * pool.length));
  return pool[index];
}

export function createPet(species: Species, rarity: Rarity, id: string): Pet {
  const base = RARITY_STATS[rarity];
  const flavor = SPECIES_MOD[species];
  return {
    id,
    species,
    rarity,
    woodMult: round2(base.wood * flavor.wood),
    damageMult: round2(base.damage * flavor.damage),
    critAdd: round2(base.crit + flavor.crit),
  };
}

export function tryEquip(state: GameState, id: string): boolean {
  if (state.equipped.includes(id)) return true;
  if (!state.pets.some((pet) => pet.id === id)) return false;
  if (state.equipped.length >= equipSlots(state)) return false;
  state.equipped.push(id);
  return true;
}

export function tryUnequip(state: GameState, id: string): boolean {
  const index = state.equipped.indexOf(id);
  if (index < 0) return false;
  state.equipped.splice(index, 1);
  return true;
}

export function hatchPet(state: GameState, egg: EggKind, rng: () => number): Pet | null {
  const hatches = state.pets.length;
  const woodCost = egg === 'wood' ? woodEggCost(hatches) : 0;
  const coreCost = egg === 'crystal' ? crystalEggCost(hatches) : 0;
  if (state.wood < woodCost || state.malachite < coreCost) return null;
  state.wood -= woodCost;
  state.malachite -= coreCost;
  const rarity = rarityAt(egg, rng());
  const species = speciesAt(rarity, rng());
  const pet = createPet(species, rarity, `pet-${state.pets.length + 1}`);
  state.pets.push(pet);
  tryEquip(state, pet.id);
  return pet;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
