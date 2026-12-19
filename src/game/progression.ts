import { BOSSES, TREE_STATS, woodGained } from './balance';
import { createPet, RARITY_ORDER } from './pets';
import { grantCores, grantWood } from './state';
import type { GameState, Rarity, Species } from './types';

export const BOSS_COUNT = BOSSES.length;
export const GOLDEN_MIN_SECONDS = 35;
export const GOLDEN_MAX_SECONDS = 55;
export const GOLDEN_WOOD_MULT = 5;
export const FRENZY_CHOPS = 28;
export const FRENZY_SECONDS = 15;
export const FRENZY_WOOD_MULT = 3;
export const IMMORTAL_BONUS_STEP = 0.1;

const SPECIES_ORDER: Species[] = ['slime', 'golem', 'fox', 'owl', 'drake'];

/** Boss `index` is open for the highest reached stage, or after the previous boss falls. */
export function bossUnlocked(state: GameState, index: number): boolean {
  if (index < 0 || index >= BOSSES.length) return false;
  if (index === 0) return true;
  const highestStage = Math.floor(state.unlockedRoomIndex / 3) + 1;
  if (index + 1 <= highestStage) return true;
  return (state.bossesBeaten[index - 1] ?? 0) > 0;
}

export function nextGoldenDelay(rng: () => number = Math.random): number {
  const roll = Math.min(1, Math.max(0, rng()));
  return GOLDEN_MIN_SECONDS + roll * (GOLDEN_MAX_SECONDS - GOLDEN_MIN_SECONDS);
}

/** Hit wood after a golden tree and/or frenzy. Golden is ×5, frenzy is ×3, and they stack. */
export function eventWood(base: number, opts: { golden?: boolean; frenzy?: boolean } = {}): number {
  if (!(base > 0) || !Number.isFinite(base)) return 0;
  let value = base;
  if (opts.golden) value *= GOLDEN_WOOD_MULT;
  if (opts.frenzy) value *= FRENZY_WOOD_MULT;
  return value;
}

export function addFrenzyChop(charge: number): { charge: number; started: boolean } {
  const chops = Math.max(0, Math.round(Math.max(0, charge) * FRENZY_CHOPS)) + 1;
  if (chops >= FRENZY_CHOPS) return { charge: 0, started: true };
  return { charge: chops / FRENZY_CHOPS, started: false };
}

export function immortalMaxHp(tier: number): number {
  const t = Math.max(1, Math.floor(tier));
  return Math.round(1800 * Math.pow(2.8, t - 1));
}

export function immortalCores(tier: number): number {
  const t = Math.max(1, Math.floor(tier));
  return Math.max(1, Math.round(5 * Math.pow(1.85, t - 1)));
}

export function immortalJackpotWood(state: GameState, tier: number): number {
  const t = Math.max(1, Math.floor(tier));
  const hit = woodGained(state, TREE_STATS.immortal.yield, false);
  return Math.max(1, Math.floor(hit * (12 + 8 * (t - 1))));
}

export interface ImmortalPayout {
  tier: number;
  cores: number;
  wood: number;
  bonus: number;
  nextHp: number;
}

export function claimImmortalMilestone(state: GameState): ImmortalPayout {
  const tier = Math.max(1, Math.floor(state.immortalTier || 1));
  const cores = immortalCores(tier);
  const wood = immortalJackpotWood(state, tier);
  grantCores(state, cores);
  grantWood(state, wood);
  state.immortalBonus = Math.round((state.immortalBonus + IMMORTAL_BONUS_STEP) * 1000) / 1000;
  state.immortalTier = tier + 1;
  return { tier, cores, wood, bonus: state.immortalBonus, nextHp: immortalMaxHp(state.immortalTier) };
}

export interface MergeStack {
  species: Species;
  rarity: Rarity;
  count: number;
}

export function mergeStacks(state: GameState): MergeStack[] {
  const counts = new Map<string, MergeStack>();
  for (const pet of state.pets) {
    if (pet.rarity === 'mythic') continue;
    const key = `${pet.species}:${pet.rarity}`;
    const row = counts.get(key) ?? { species: pet.species, rarity: pet.rarity, count: 0 };
    row.count += 1;
    counts.set(key, row);
  }
  return [...counts.values()].filter((row) => row.count >= 3);
}

export interface MergeResult {
  pet: ReturnType<typeof createPet>;
  consumed: string[];
}

function nextPetId(state: GameState): string {
  const ids = new Set(state.pets.map((pet) => pet.id));
  let n = state.pets.length + 1;
  while (ids.has(`pet-${n}`)) n += 1;
  return `pet-${n}`;
}

/** Fuse exactly 3 of the same species and rarity into the next tier. */
export function mergePets(state: GameState, species: Species, rarity: Rarity): MergeResult | null {
  const rank = RARITY_ORDER.indexOf(rarity);
  if (rank < 0 || rank >= RARITY_ORDER.length - 1) return null;
  const matches = state.pets.filter((pet) => pet.species === species && pet.rarity === rarity);
  if (matches.length < 3) return null;
  const unequipped = matches.filter((pet) => !state.equipped.includes(pet.id));
  const equipped = matches.filter((pet) => state.equipped.includes(pet.id));
  const chosen = [...unequipped, ...equipped].slice(0, 3);
  const consumed = chosen.map((pet) => pet.id);
  const keepEquipped = chosen.some((pet) => state.equipped.includes(pet.id));
  const gone = new Set(consumed);
  state.pets = state.pets.filter((pet) => !gone.has(pet.id));
  state.equipped = state.equipped.filter((id) => !gone.has(id));
  const pet = createPet(species, RARITY_ORDER[rank + 1], nextPetId(state));
  state.pets.push(pet);
  if (keepEquipped) state.equipped.push(pet.id);
  return { pet, consumed };
}

/** Fuse every ready stack, then cascade so 9 commons can become 1 epic. */
export function mergeAllPets(state: GameState): MergeResult[] {
  const results: MergeResult[] = [];
  for (let guard = 0; guard < 80; guard += 1) {
    let made = false;
    for (const species of SPECIES_ORDER) {
      for (const rarity of RARITY_ORDER) {
        if (rarity === 'mythic') continue;
        const result = mergePets(state, species, rarity);
        if (!result) continue;
        results.push(result);
        made = true;
        break;
      }
      if (made) break;
    }
    if (!made) break;
  }
  return results;
}
