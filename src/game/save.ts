import { offlineGain } from './offline';
import { createInitialState, grantWood } from './state';
import type { GameState, KeyValueStore, Pet, Rarity, Species } from './types';
import { SAVE_KEY } from './balance';

export { SAVE_KEY };

const RARITIES: Rarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];
const SPECIES: Species[] = ['slime', 'golem', 'fox', 'owl', 'drake'];

export interface SaveBlob {
  v: 1;
  savedAt: number;
  state: GameState;
}

function num(value: unknown, fallback: number, min = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, value);
}

function int(value: unknown, fallback: number, min = 0, max = 1_000_000): number {
  const n = num(value, fallback, min);
  return Math.min(max, Math.floor(n));
}

function isPet(value: unknown): value is Pet {
  if (!value || typeof value !== 'object') return false;
  const pet = value as Pet;
  return (
    typeof pet.id === 'string' &&
    pet.id.length > 0 &&
    pet.id.length < 40 &&
    SPECIES.includes(pet.species) &&
    RARITIES.includes(pet.rarity) &&
    typeof pet.woodMult === 'number' &&
    Number.isFinite(pet.woodMult) &&
    typeof pet.damageMult === 'number' &&
    Number.isFinite(pet.damageMult) &&
    typeof pet.critAdd === 'number' &&
    Number.isFinite(pet.critAdd)
  );
}

export function sanitizeState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<GameState>;
  const base = createInitialState();
  const skillsRaw = (src.skills ?? {}) as Partial<GameState['skills']>;
  const petSlot = Math.min(3, int(skillsRaw.petSlot, 0, 0, 3));
  const pets = Array.isArray(src.pets) ? src.pets.filter(isPet).slice(0, 400) : [];
  const known = new Set(pets.map((pet) => pet.id));
  const equipped = Array.isArray(src.equipped)
    ? src.equipped.filter((id): id is string => typeof id === 'string' && known.has(id)).slice(0, 3 + petSlot)
    : [];
  const beaten = Array.isArray(src.bossesBeaten) ? src.bossesBeaten : [];
  const state: GameState = {
    wood: num(src.wood, base.wood),
    malachite: num(src.malachite, 0),
    prestigeCrystals: num(src.prestigeCrystals, 0),
    lifetimeWood: num(src.lifetimeWood, 0),
    runWood: num(src.runWood, 0),
    strength: Math.max(1, num(src.strength, base.strength)),
    swingLevel: int(src.swingLevel, 0),
    critChanceLevel: int(src.critChanceLevel, 0),
    critPowerLevel: int(src.critPowerLevel, 0),
    workers: int(src.workers, 0, 0, 500),
    axeTier: int(src.axeTier, 0, 0, 5),
    pets,
    equipped,
    skills: {
      woodMult: int(skillsRaw.woodMult, 0),
      swing: int(skillsRaw.swing, 0),
      petSlot,
      autoCrit: int(skillsRaw.autoCrit, 0),
      startStrength: int(skillsRaw.startStrength, 0),
      autoUpgrade: Math.min(1, int(skillsRaw.autoUpgrade, 0, 0, 1)),
    },
    bossesBeaten: Array.from({ length: 7 }, (_, index) => int(beaten[index], 0)),
    immortalTier: int((src as { immortalTier?: unknown }).immortalTier, 1, 1, 1_000_000),
    immortalBonus: num((src as { immortalBonus?: unknown }).immortalBonus, 0),
    heroX: finiteOr(src.heroX, base.heroX),
    heroZ: finiteOr(src.heroZ, base.heroZ),
    heroRot: finiteOr(src.heroRot, 0),
    unlockedRoomIndex: int(src.unlockedRoomIndex, 0, 0, 20),
  };
  return state;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function serialize(state: GameState, savedAt = Date.now()): string {
  const blob: SaveBlob = { v: 1, savedAt, state };
  return JSON.stringify(blob);
}

export function parseSave(raw: string | null): { state: GameState; savedAt: number } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveBlob>;
    if (parsed.v !== 1) return null;
    const state = sanitizeState(parsed.state);
    if (!state) return null;
    const savedAt = typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : Date.now();
    return { state, savedAt };
  } catch {
    return null;
  }
}

export function saveGame(store: KeyValueStore, state: GameState, now = Date.now()): void {
  store.setItem(SAVE_KEY, serialize(state, now));
}

export function loadGame(
  store: KeyValueStore,
  now = Date.now(),
): { state: GameState; offlineWood: number; elapsed: number; found: boolean } {
  const parsed = parseSave(store.getItem(SAVE_KEY));
  if (!parsed) {
    return { state: createInitialState(), offlineWood: 0, elapsed: 0, found: false };
  }
  const elapsed = Math.max(0, (now - parsed.savedAt) / 1000);
  const offlineWood = offlineGain(parsed.state, elapsed);
  grantWood(parsed.state, offlineWood);
  return { state: parsed.state, offlineWood, elapsed, found: true };
}
