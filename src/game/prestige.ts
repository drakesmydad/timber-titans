import { crystalsFromRun, rebirthStrength, skillCost } from './balance';
import type { GameState, SkillId } from './types';

export function buySkill(state: GameState, id: SkillId): boolean {
  const cost = skillCost(state.skills, id);
  if (cost == null || state.prestigeCrystals < cost) return false;
  state.prestigeCrystals -= cost;
  state.skills[id] += 1;
  return true;
}

/**
 * Rebirth resets wood and the regular upgrade track.
 * Keeps Malachite, axe tier, pets, equipped pets, prestige skills, and lifetime wood.
 * Stage gates close again, back to Stage 1 Room 1.
 * Crystals from this run are added, then the run counter clears.
 */
export function rebirth(state: GameState): { ok: boolean; gained: number } {
  const gained = crystalsFromRun(state.runWood);
  if (gained <= 0) return { ok: false, gained: 0 };
  state.prestigeCrystals += gained;
  state.wood = 0;
  state.runWood = 0;
  state.strength = rebirthStrength(state.skills);
  state.swingLevel = 0;
  state.critChanceLevel = 0;
  state.critPowerLevel = 0;
  state.workers = 0;
  state.unlockedRoomIndex = 0;
  return { ok: true, gained };
}
