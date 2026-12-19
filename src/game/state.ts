import {
  critChanceCost,
  critPowerCost,
  strengthCost,
  swingCost,
  workerCost,
  AXE_TIERS,
} from './balance';
import type { GameState } from './types';

export function createInitialState(): GameState {
  return {
    wood: 8000,
    malachite: 0,
    prestigeCrystals: 0,
    lifetimeWood: 0,
    runWood: 0,
    strength: 30,
    swingLevel: 0,
    critChanceLevel: 0,
    critPowerLevel: 0,
    workers: 0,
    axeTier: 0,
    pets: [],
    equipped: [],
    skills: { woodMult: 0, swing: 0, petSlot: 0, autoCrit: 0, startStrength: 0, autoUpgrade: 0 },
    bossesBeaten: [0, 0, 0, 0, 0, 0, 0],
    immortalTier: 1,
    immortalBonus: 0,
    heroX: 0,
    heroZ: 1.7,
    heroRot: 0,
    unlockedRoomIndex: 0,
  };
}

function addFinite(current: number, amount: number): number {
  const sum = current + amount;
  if (!Number.isFinite(sum)) return Number.MAX_SAFE_INTEGER;
  return sum;
}

export function grantWood(state: GameState, amount: number): void {
  if (!(amount > 0) || !Number.isFinite(amount)) return;
  state.wood = addFinite(state.wood, amount);
  state.lifetimeWood = addFinite(state.lifetimeWood, amount);
  state.runWood = addFinite(state.runWood, amount);
}

export function grantCores(state: GameState, amount: number): void {
  if (!(amount > 0) || !Number.isFinite(amount)) return;
  state.malachite = addFinite(state.malachite, amount);
}

function spendWood(state: GameState, cost: number): boolean {
  if (state.wood < cost) return false;
  state.wood -= cost;
  return true;
}

export function tryBuyStrength(state: GameState): boolean {
  const cost = strengthCost(state.strength);
  if (!spendWood(state, cost)) return false;
  state.strength += 1;
  return true;
}

export function tryBuySwing(state: GameState): boolean {
  const cost = swingCost(state.swingLevel);
  if (!spendWood(state, cost)) return false;
  state.swingLevel += 1;
  return true;
}

export function tryBuyCritChance(state: GameState): boolean {
  const cost = critChanceCost(state.critChanceLevel);
  if (!spendWood(state, cost)) return false;
  state.critChanceLevel += 1;
  return true;
}

export function tryBuyCritPower(state: GameState): boolean {
  const cost = critPowerCost(state.critPowerLevel);
  if (!spendWood(state, cost)) return false;
  state.critPowerLevel += 1;
  return true;
}

export function tryBuyWorker(state: GameState): boolean {
  const cost = workerCost(state.workers);
  if (!spendWood(state, cost)) return false;
  state.workers += 1;
  return true;
}

export function tryEvolveAxe(state: GameState): { ok: boolean; reason?: 'cores' | 'pinnacle' } {
  const next = AXE_TIERS[state.axeTier + 1];
  if (!next) return { ok: false, reason: 'pinnacle' };
  if (state.malachite < next.coreCost) return { ok: false, reason: 'cores' };
  state.malachite -= next.coreCost;
  state.axeTier += 1;
  return { ok: true };
}
