import {
  critChanceCost,
  critChanceOf,
  critPowerCost,
  playerDps,
  strengthCost,
  swingCost,
  workerCost,
} from './balance';
import { workerRoomYield } from './map';
import { passiveWoodPerSecond } from './offline';
import {
  tryBuyCritChance,
  tryBuyCritPower,
  tryBuyStrength,
  tryBuySwing,
  tryBuyWorker,
} from './state';
import type { GameState } from './types';

export const AUTO_UPGRADE_GUARD = 10_000;

export type WoodUpgradeId = 'strength' | 'swing' | 'critChance' | 'critPower' | 'worker';

const UPGRADES: WoodUpgradeId[] = ['strength', 'swing', 'critChance', 'critPower', 'worker'];

export function autoUpgradeUnlocked(state: GameState): boolean {
  return state.skills.autoUpgrade > 0;
}

/** Player chop DPS on the best open room, plus worker DPS. */
export function autoUpgradeDps(state: GameState): number {
  const yieldMult = workerRoomYield(state);
  return playerDps(state, yieldMult) + passiveWoodPerSecond(state);
}

function costOf(state: GameState, id: WoodUpgradeId): number {
  if (id === 'strength') return strengthCost(state.strength);
  if (id === 'swing') return swingCost(state.swingLevel);
  if (id === 'critChance') return critChanceCost(state.critChanceLevel);
  if (id === 'critPower') return critPowerCost(state.critPowerLevel);
  return workerCost(state.workers);
}

function buy(state: GameState, id: WoodUpgradeId): boolean {
  if (id === 'strength') return tryBuyStrength(state);
  if (id === 'swing') return tryBuySwing(state);
  if (id === 'critChance') return tryBuyCritChance(state);
  if (id === 'critPower') return tryBuyCritPower(state);
  return tryBuyWorker(state);
}

function trialState(state: GameState): GameState {
  return {
    ...state,
    skills: state.skills,
    pets: state.pets,
    equipped: state.equipped,
    bossesBeaten: state.bossesBeaten,
  };
}

export interface AutoUpgradeChoice {
  id: WoodUpgradeId;
  cost: number;
  deltaDps: number;
  ratio: number;
}

/** Best affordable wood upgrade by DPS gained per wood. Zero-gain buys, such as capped crit, are skipped. */
export function chooseAutoUpgrade(state: GameState): AutoUpgradeChoice | null {
  const base = autoUpgradeDps(state);
  let best: AutoUpgradeChoice | null = null;
  for (const id of UPGRADES) {
    const cost = costOf(state, id);
    if (state.wood < cost) continue;
    if (id === 'critChance' && critChanceOf(state) >= 0.85) continue;
    const trial = trialState(state);
    if (!buy(trial, id)) continue;
    const deltaDps = autoUpgradeDps(trial) - base;
    if (!(deltaDps > 1e-9)) continue;
    const ratio = deltaDps / cost;
    if (
      !best ||
      ratio > best.ratio + 1e-12 ||
      (Math.abs(ratio - best.ratio) <= 1e-12 && deltaDps > best.deltaDps)
    ) {
      best = { id, cost, deltaDps, ratio };
    }
  }
  return best;
}

export function canAffordAutoUpgrade(state: GameState): boolean {
  if (!autoUpgradeUnlocked(state)) return false;
  return UPGRADES.some((id) => state.wood >= costOf(state, id));
}

export interface AutoUpgradeResult {
  buys: number;
  dpsBefore: number;
  dpsAfter: number;
  spent: number;
}

export function runAutoUpgrade(state: GameState): AutoUpgradeResult {
  const dpsBefore = autoUpgradeDps(state);
  const woodBefore = state.wood;
  let buys = 0;
  if (autoUpgradeUnlocked(state)) {
    for (let i = 0; i < AUTO_UPGRADE_GUARD; i++) {
      const choice = chooseAutoUpgrade(state);
      if (!choice) break;
      if (!buy(state, choice.id)) break;
      buys += 1;
    }
  }
  return {
    buys,
    dpsBefore,
    dpsAfter: autoUpgradeDps(state),
    spent: woodBefore - state.wood,
  };
}
