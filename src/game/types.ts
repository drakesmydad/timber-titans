export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type Species = 'slime' | 'golem' | 'fox' | 'owl' | 'drake';
export type EggKind = 'wood' | 'crystal';
export type SkillId = 'woodMult' | 'swing' | 'petSlot' | 'autoCrit' | 'startStrength' | 'autoUpgrade';
export type SheetId = 'upgrades' | 'pets' | 'boss' | 'prestige' | 'map';
export type TreeKind =
  | 'pine'
  | 'oak'
  | 'birch'
  | 'redwood'
  | 'frost'
  | 'ember'
  | 'astral'
  | 'crystal'
  | 'immortal';

export interface Pet {
  id: string;
  species: Species;
  rarity: Rarity;
  woodMult: number;
  damageMult: number;
  critAdd: number;
}

export interface Skills {
  woodMult: number;
  swing: number;
  petSlot: number;
  autoCrit: number;
  startStrength: number;
  autoUpgrade: number;
}

export interface GameState {
  wood: number;
  malachite: number;
  prestigeCrystals: number;
  lifetimeWood: number;
  runWood: number;
  strength: number;
  swingLevel: number;
  critChanceLevel: number;
  critPowerLevel: number;
  workers: number;
  axeTier: number;
  pets: Pet[];
  equipped: string[];
  skills: Skills;
  bossesBeaten: number[];
  /** Current Immortal Tree tier. 1 on a fresh or legacy save. */
  immortalTier: number;
  /** Permanent wood multiplier bonus from immortal milestones. 0.1 per clear. */
  immortalBonus: number;
  heroX: number;
  heroZ: number;
  heroRot: number;
  /** Highest open room. 0 is Stage 1 Room 1. 20 is Stage 7 Room 3. */
  unlockedRoomIndex: number;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
