import { OFFLINE_CAP_SECONDS, playerDps } from './balance';
import { workerRoomYield } from './map';
import type { GameState } from './types';

/** Workers chop the highest unlocked room at 62% of active efficiency. */
export const OFFLINE_EFFICIENCY = 0.62;

export function passiveWoodPerSecond(state: GameState): number {
  if (state.workers <= 0) return 0;
  return state.workers * playerDps(state, workerRoomYield(state)) * OFFLINE_EFFICIENCY;
}

export function offlineGain(state: GameState, elapsedSec: number): number {
  if (!Number.isFinite(elapsedSec) || elapsedSec <= 0) return 0;
  const t = Math.min(OFFLINE_CAP_SECONDS, elapsedSec);
  const gain = passiveWoodPerSecond(state) * t;
  if (!Number.isFinite(gain) || gain <= 0) return 0;
  return gain;
}
