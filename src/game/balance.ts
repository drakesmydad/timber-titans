import type { GameState, SkillId, Skills, TreeKind } from './types';

export const SAVE_KEY = 'timber-titans.v1';
export const OFFLINE_CAP_SECONDS = 8 * 60 * 60;
export const PRESTIGE_THRESHOLD = 50_000;
export const BOSS_DURATION = 30;
export const REBIRTH_BASE_STRENGTH = 12;
export const START_STRENGTH_PER_RANK = 6;
export const BASE_PET_SLOTS = 3;
export const MAX_EXTRA_PET_SLOTS = 3;

export const AXE_TIERS = [
  { id: 'wood', name: 'Wood', multiplier: 1, coreCost: 0 },
  { id: 'iron', name: 'Iron', multiplier: 2.6, coreCost: 8 },
  { id: 'gold', name: 'Gold', multiplier: 6.5, coreCost: 24 },
  { id: 'crystal', name: 'Crystal', multiplier: 16, coreCost: 70 },
  { id: 'malachite', name: 'Malachite', multiplier: 42, coreCost: 180 },
  { id: 'astral', name: 'Astral', multiplier: 110, coreCost: 460 },
] as const;

export const FRENZY_SWING_MULT = 1.35;

export const BOSSES = [
  { id: 'moss', name: 'Moss Guardian', zone: 'Pinewood Valley', stage: 1, hp: 800, cores: 8 },
  { id: 'ironbark', name: 'Ironbark Golem', zone: 'Autumn Oakwoods', stage: 2, hp: 22_000, cores: 26 },
  { id: 'staglord', name: 'Gilded Staglord', zone: 'Golden Birch Highlands', stage: 3, hp: 280_000, cores: 90 },
  { id: 'canyon', name: 'Canyon Titan', zone: 'Redstone Canyon', stage: 4, hp: 4_800_000, cores: 320 },
  { id: 'frostfang', name: 'Frostfang Yeti', zone: 'Frostbark Tundra', stage: 5, hp: 85_000_000, cores: 1_200 },
  { id: 'magma', name: 'Magma Behemoth', zone: 'Magma Ashlands', stage: 6, hp: 1_600_000_000, cores: 4_800 },
  { id: 'astral', name: 'Astral Warden', zone: 'Astral Sanctum', stage: 7, hp: 42_000_000_000, cores: 18_000 },
] as const;

export const TREE_STATS: Record<
  TreeKind,
  { name: string; yield: number; hp: number; respawn: number; immortal?: boolean }
> = {
  pine: { name: 'Pine', yield: 4, hp: 240, respawn: 5.5 },
  oak: { name: 'Ancient Oak', yield: 10, hp: 3200, respawn: 8 },
  birch: { name: 'Golden Birch', yield: 22, hp: 16000, respawn: 10 },
  crystal: { name: 'Crystal Redwood', yield: 50, hp: 64000, respawn: 12 },
  redwood: { name: 'Crimson Redwood', yield: 6500, hp: 500000, respawn: 8 },
  frost: { name: 'Frost Pine', yield: 75000, hp: 6000000, respawn: 8 },
  ember: { name: 'Ember Canopy', yield: 900000, hp: 70000000, respawn: 9 },
  astral: { name: 'Starlight Tree', yield: 11000000, hp: 800000000, respawn: 9 },
  immortal: { name: 'The Immortal Tree', yield: 8, hp: 1800, respawn: 0, immortal: true },
};

export function scaledCost(base: number, growth: number, level: number): number {
  const lv = Math.max(0, Math.min(500, level));
  const raw = base * Math.pow(growth, lv);
  if (!Number.isFinite(raw)) return Number.MAX_SAFE_INTEGER;
  return Math.max(1, Math.round(raw));
}

export function strengthCost(level: number): number {
  return scaledCost(28, 1.135, Math.max(0, level - 1));
}

export function swingCost(level: number): number {
  return scaledCost(80, 1.16, level);
}

export function critChanceCost(level: number): number {
  return scaledCost(120, 1.17, level);
}

export function critPowerCost(level: number): number {
  return scaledCost(150, 1.17, level);
}

export function workerCost(count: number): number {
  return scaledCost(900, 1.34, count);
}

export function woodEggCost(hatches: number): number {
  return scaledCost(500, 1.16, hatches);
}

export function crystalEggCost(hatches: number): number {
  return scaledCost(6, 1.22, hatches);
}

export function equipSlots(state: GameState): number {
  const extra = Math.max(0, Math.min(MAX_EXTRA_PET_SLOTS, state.skills.petSlot));
  return BASE_PET_SLOTS + extra;
}

export function equippedMods(state: GameState): { wood: number; damage: number; crit: number } {
  let wood = 1;
  let damage = 1;
  let crit = 0;
  const slots = equipSlots(state);
  const limit = Math.min(slots, state.equipped.length);
  for (let i = 0; i < limit; i++) {
    const pet = state.pets.find((p) => p.id === state.equipped[i]);
    if (!pet) continue;
    wood *= pet.woodMult;
    damage *= pet.damageMult;
    crit += pet.critAdd;
  }
  return { wood, damage, crit };
}

export function axeMultiplier(tier: number): number {
  const idx = Math.max(0, Math.min(AXE_TIERS.length - 1, Math.floor(tier)));
  return AXE_TIERS[idx].multiplier;
}

export function prestigeFactor(state: GameState): number {
  return 1 + state.skills.woodMult * 0.25;
}

export function chopsPerSecond(state: GameState, boost = false, frenzy = false): number {
  const base = 1.2 + state.swingLevel * 0.11;
  const prestige = 1 + state.skills.swing * 0.08;
  const rate = base * prestige * (frenzy ? FRENZY_SWING_MULT : 1);
  return Math.max(0.3, boost ? rate * 2.2 : rate);
}

export function critChanceOf(state: GameState, boost = false): number {
  const pets = equippedMods(state);
  const base = 0.05 + state.critChanceLevel * 0.012;
  const extra = state.skills.autoCrit * 0.03 + pets.crit + (boost ? 0.22 : 0);
  return Math.min(0.85, base + extra);
}

export function critMultiplier(state: GameState): number {
  return 2 + state.critPowerLevel * 0.28;
}

/** Wood (tree yield) and boss damage (yield 1) share this strike. */
export function strikeValue(state: GameState, yieldMult: number, isCrit: boolean): number {
  const mods = equippedMods(state);
  let value =
    state.strength *
    axeMultiplier(state.axeTier) *
    yieldMult *
    mods.wood *
    mods.damage *
    prestigeFactor(state) *
    (1 + Math.max(0, state.immortalBonus || 0));
  if (isCrit) value *= critMultiplier(state);
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

export function woodGained(state: GameState, treeYield: number, isCrit: boolean): number {
  return strikeValue(state, treeYield, isCrit);
}

export function bossDamage(state: GameState, isCrit: boolean): number {
  return strikeValue(state, 1, isCrit);
}

export function expectedStrike(state: GameState, yieldMult: number, boost = false): number {
  const cc = critChanceOf(state, boost);
  const normal = strikeValue(state, yieldMult, false);
  const crit = strikeValue(state, yieldMult, true);
  return normal * (1 - cc) + crit * cc;
}

export function playerDps(state: GameState, yieldMult = 1, boost = false): number {
  return expectedStrike(state, yieldMult, boost) * chopsPerSecond(state, boost);
}

export function skillCost(skills: Skills, id: SkillId): number | null {
  const rank = skills[id];
  if (id === 'petSlot') {
    const costs = [4, 9, 16];
    if (rank >= costs.length) return null;
    return costs[rank];
  }
  if (id === 'autoUpgrade') {
    if (rank >= 1) return null;
    return 2;
  }
  const base = id === 'autoCrit' ? 2 : 1;
  return Math.max(1, Math.round(base * Math.pow(1.45, rank)));
}

/** Crystals minted by a run. Zero below the threshold, then ~3 * (run/threshold)^0.55. */
export function crystalsFromRun(runWood: number): number {
  if (!(runWood >= PRESTIGE_THRESHOLD)) return 0;
  return Math.max(1, Math.floor(Math.pow(runWood / PRESTIGE_THRESHOLD, 0.55) * 3));
}

export interface BossOutcome {
  win: boolean;
  damage: number;
  cores: number;
  timeLeft: number;
}

export function resolveBossFight(input: {
  dps: number;
  burstDamage: number;
  taps: number;
  hp: number;
  duration: number;
  baseCores: number;
}): BossOutcome {
  const dps = Math.max(0, input.dps);
  const burst = Math.max(0, input.burstDamage) * Math.max(0, input.taps);
  const duration = input.duration;
  const hp = input.hp;
  if (hp > 0 && burst >= hp) {
    return {
      win: true,
      damage: burst,
      cores: input.baseCores + Math.floor(duration / 5),
      timeLeft: duration,
    };
  }
  const damage = dps * duration + burst;
  if (!(dps > 0) || damage < hp) {
    return { win: false, damage, cores: 0, timeLeft: 0 };
  }
  const timeToKill = Math.max(0, hp - burst) / dps;
  const timeLeft = Math.max(0, duration - timeToKill);
  return {
    win: true,
    damage,
    cores: input.baseCores + Math.floor(timeLeft / 5),
    timeLeft,
  };
}

export function rebirthStrength(skills: Skills): number {
  return REBIRTH_BASE_STRENGTH + skills.startStrength * START_STRENGTH_PER_RANK;
}
