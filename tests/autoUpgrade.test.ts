import { describe, expect, it } from 'vitest';
import {
  autoUpgradeDps,
  autoUpgradeUnlocked,
  canAffordAutoUpgrade,
  chooseAutoUpgrade,
  runAutoUpgrade,
  type WoodUpgradeId,
} from '../src/game/autoUpgrade';
import {
  critChanceCost,
  critChanceOf,
  critPowerCost,
  skillCost,
  strengthCost,
  swingCost,
  workerCost,
} from '../src/game/balance';
import { buySkill, rebirth } from '../src/game/prestige';
import { parseSave, serialize } from '../src/game/save';
import {
  createInitialState,
  tryBuyCritChance,
  tryBuyCritPower,
  tryBuyStrength,
  tryBuySwing,
  tryBuyWorker,
} from '../src/game/state';
import { renderSheet } from '../src/ui/sheets';
import type { GameState } from '../src/game/types';

function clone(state: GameState): GameState {
  return {
    ...state,
    skills: { ...state.skills },
    pets: [...state.pets],
    equipped: [...state.equipped],
    bossesBeaten: [...state.bossesBeaten] as GameState['bossesBeaten'],
  };
}

function expectedBest(state: GameState): WoodUpgradeId | null {
  const options: { id: WoodUpgradeId; cost: number; buy: (s: GameState) => boolean }[] = [
    { id: 'strength', cost: strengthCost(state.strength), buy: tryBuyStrength },
    { id: 'swing', cost: swingCost(state.swingLevel), buy: tryBuySwing },
    { id: 'critChance', cost: critChanceCost(state.critChanceLevel), buy: tryBuyCritChance },
    { id: 'critPower', cost: critPowerCost(state.critPowerLevel), buy: tryBuyCritPower },
    { id: 'worker', cost: workerCost(state.workers), buy: tryBuyWorker },
  ];
  const base = autoUpgradeDps(state);
  let best: { id: WoodUpgradeId; ratio: number; delta: number } | null = null;
  for (const option of options) {
    if (state.wood < option.cost) continue;
    if (option.id === 'critChance' && critChanceOf(state) >= 0.85) continue;
    const trial = clone(state);
    if (!option.buy(trial)) continue;
    const delta = autoUpgradeDps(trial) - base;
    if (!(delta > 1e-9)) continue;
    const ratio = delta / option.cost;
    if (!best || ratio > best.ratio + 1e-12 || (Math.abs(ratio - best.ratio) <= 1e-12 && delta > best.delta)) {
      best = { id: option.id, ratio, delta };
    }
  }
  return best?.id ?? null;
}

describe('prestige auto upgrade', () => {
  it('unlocks for 2 crystals and stays unlocked through rebirth', () => {
    const state = createInitialState();
    expect(autoUpgradeUnlocked(state)).toBe(false);
    expect(skillCost(state.skills, 'autoUpgrade')).toBe(2);
    state.prestigeCrystals = 2;
    expect(buySkill(state, 'autoUpgrade')).toBe(true);
    expect(state.skills.autoUpgrade).toBe(1);
    expect(state.prestigeCrystals).toBe(0);
    expect(skillCost(state.skills, 'autoUpgrade')).toBeNull();
    expect(autoUpgradeUnlocked(state)).toBe(true);

    state.runWood = 50_000;
    const result = rebirth(state);
    expect(result.ok).toBe(true);
    expect(state.skills.autoUpgrade).toBe(1);
    expect(autoUpgradeUnlocked(state)).toBe(true);
  });

  it('migrates old saves with the perk locked and round-trips an unlock', () => {
    const state = createInitialState();
    state.wood = 3333;
    const blob = JSON.parse(serialize(state, 20)) as { state: { skills: Record<string, number> } };
    delete blob.state.skills.autoUpgrade;
    const loaded = parseSave(JSON.stringify({ v: 1, savedAt: 20, state: blob.state }));
    expect(loaded?.state.skills.autoUpgrade).toBe(0);
    expect(loaded?.state.wood).toBe(3333);
    expect(autoUpgradeUnlocked(loaded!.state)).toBe(false);

    state.skills.autoUpgrade = 1;
    const kept = parseSave(serialize(state, 21));
    expect(kept?.state.skills.autoUpgrade).toBe(1);
  });

  it('hides the Upgrades button until the perk is unlocked', () => {
    const locked = createInitialState();
    expect(renderSheet('upgrades', locked)).not.toContain('data-act="auto-upgrade"');
    expect(renderSheet('prestige', locked)).toContain('Auto Upgrade');
    expect(canAffordAutoUpgrade(locked)).toBe(false);

    locked.skills.autoUpgrade = 1;
    const html = renderSheet('upgrades', locked);
    expect(html).toContain('data-act="auto-upgrade"');
    expect(html).toContain('Spend all wood · max DPS');
    expect(html).not.toMatch(/id="auto-upgrade-btn"[^>]*disabled/);
    expect(canAffordAutoUpgrade(locked)).toBe(true);

    locked.wood = 0;
    const broke = renderSheet('upgrades', locked);
    expect(broke).toContain('data-act="auto-upgrade"');
    expect(broke).toMatch(/id="auto-upgrade-btn"[^>]*disabled/);
    expect(canAffordAutoUpgrade(locked)).toBe(false);
  });

  it('buys the wood upgrade with the best DPS per wood', () => {
    const state = createInitialState();
    state.skills.autoUpgrade = 1;
    state.wood = 5_000;
    const expected = expectedBest(state);
    const choice = chooseAutoUpgrade(state);
    expect(choice?.id).toBe(expected);

    const before = autoUpgradeDps(state);
    const result = runAutoUpgrade(state);
    expect(result.buys).toBeGreaterThan(0);
    expect(result.dpsAfter).toBeGreaterThan(before);
    expect(state.wood).toBeLessThan(5_000);
    expect(result.spent).toBe(5_000 - state.wood);
    expect(chooseAutoUpgrade(state)).toBeNull();
  });

  it('does not buy crit chance once the 85% cap is reached', () => {
    const state = createInitialState();
    state.skills.autoUpgrade = 1;
    state.critChanceLevel = 80;
    expect(critChanceOf(state)).toBe(0.85);
    state.wood = 1_000_000;
    const before = state.critChanceLevel;
    runAutoUpgrade(state);
    expect(state.critChanceLevel).toBe(before);
  });

  it('never spends cores or crystals and stops when wood runs out', () => {
    const state = createInitialState();
    state.skills.autoUpgrade = 1;
    state.wood = 400;
    state.malachite = 9;
    state.prestigeCrystals = 4;
    state.axeTier = 1;
    const result = runAutoUpgrade(state);
    expect(result.buys).toBeGreaterThan(0);
    expect(state.malachite).toBe(9);
    expect(state.prestigeCrystals).toBe(4);
    expect(state.axeTier).toBe(1);
    expect(chooseAutoUpgrade(state)).toBeNull();
    expect(state.wood).toBeGreaterThanOrEqual(0);
  });

  it('does nothing while the perk is locked', () => {
    const state = createInitialState();
    state.wood = 8000;
    const result = runAutoUpgrade(state);
    expect(result.buys).toBe(0);
    expect(state.wood).toBe(8000);
    expect(state.strength).toBe(30);
  });
});
