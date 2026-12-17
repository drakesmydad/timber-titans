import { describe, expect, it } from 'vitest';
import { passiveWoodPerSecond } from '../src/game/offline';
import {
  ROOM_COUNT,
  ROOM_HP_MULT,
  ROOM_YIELD_MULT,
  ROOMS,
  STAGES,
  roomByIndex,
  tryUnlockNext,
} from '../src/game/map';
import { rebirth } from '../src/game/prestige';
import { parseSave, serialize } from '../src/game/save';
import { createInitialState } from '../src/game/state';

const COSTS = [
  0, 150, 800, 3_500, 14_000, 55_000, 220_000, 900_000, 3_800_000, 16_000_000, 70_000_000, 300_000_000,
  1_400_000_000, 6_500_000_000, 30_000_000_000, 150_000_000_000, 750_000_000_000, 3_800_000_000_000,
  20_000_000_000_000, 120_000_000_000_000, 750_000_000_000_000,
];

describe('7 stages × 3 rooms', () => {
  it('lists 21 rooms in stage order with the spec unlock costs', () => {
    expect(STAGES).toHaveLength(7);
    expect(ROOMS).toHaveLength(ROOM_COUNT);
    expect(ROOMS.map((room) => room.cost)).toEqual(COSTS);
    for (const stage of STAGES) {
      const rooms = ROOMS.filter((room) => room.stage === stage.id);
      expect(rooms.map((room) => room.room)).toEqual([1, 2, 3]);
      expect(new Set(rooms.map((room) => room.kind)).size).toBe(1);
      expect(rooms[0].stagePortal).toBe(true);
      expect(rooms[1].stagePortal).toBe(false);
    }
    expect(ROOMS[0].name).toBe('Sapling Clearing');
    expect(ROOMS[3].name).toBe('Amber Grove');
    expect(ROOMS[20].name).toBe('Celestial Grove');
  });

  it('scales HP and wood from room 1 to room 3 inside every stage', () => {
    for (const stage of STAGES) {
      const rooms = ROOMS.filter((room) => room.stage === stage.id);
      expect(rooms[1].hp / rooms[0].hp).toBeCloseTo(ROOM_HP_MULT[1], 5);
      expect(rooms[2].hp / rooms[0].hp).toBeCloseTo(ROOM_HP_MULT[2], 5);
      expect(rooms[1].yield / rooms[0].yield).toBeCloseTo(ROOM_YIELD_MULT[1], 5);
      expect(rooms[2].yield / rooms[0].yield).toBeCloseTo(ROOM_YIELD_MULT[2], 5);
      expect(rooms[1].hp / rooms[0].hp).toBeGreaterThan(3);
      expect(rooms[1].hp / rooms[0].hp).toBeLessThan(3.5);
      expect(rooms[2].yield / rooms[0].yield).toBeGreaterThan(8);
      expect(rooms[2].yield / rooms[0].yield).toBeLessThan(9);
      expect(rooms[2].scale).toBeGreaterThan(rooms[1].scale);
      expect(rooms[1].scale).toBeGreaterThan(rooms[0].scale);
    }
  });

  it('unlocks only the next room and deducts its wood cost', () => {
    const state = createInitialState();
    state.wood = 100;
    expect(state.unlockedRoomIndex).toBe(0);
    expect(tryUnlockNext(state)).toBe(false);
    expect(state.unlockedRoomIndex).toBe(0);
    expect(state.wood).toBe(100);

    state.wood = 10_000;
    expect(tryUnlockNext(state)).toBe(true);
    expect(state.unlockedRoomIndex).toBe(1);
    expect(state.wood).toBe(10_000 - 150);
    expect(tryUnlockNext(state)).toBe(true);
    expect(state.unlockedRoomIndex).toBe(2);
    expect(state.wood).toBe(10_000 - 150 - 800);
    expect(roomByIndex(state.unlockedRoomIndex).name).toBe('Elder Pines');
  });

  it('scales worker income to the highest unlocked room', () => {
    const state = createInitialState();
    state.workers = 2;
    const pines = passiveWoodPerSecond(state);
    state.unlockedRoomIndex = 2;
    expect(passiveWoodPerSecond(state)).toBeCloseTo(pines * ROOM_YIELD_MULT[2], 4);
  });

  it('migrates old v1 saves and keeps the wallet', () => {
    const state = createInitialState();
    state.wood = 4242;
    state.malachite = 3;
    state.axeTier = 2;
    const raw = JSON.parse(serialize(state, 10)) as { state: Record<string, unknown> };
    delete raw.state.unlockedRoomIndex;
    const loaded = parseSave(JSON.stringify({ v: 1, savedAt: 10, state: raw.state }));
    expect(loaded?.state.unlockedRoomIndex).toBe(0);
    expect(loaded?.state.wood).toBe(4242);
    expect(loaded?.state.malachite).toBe(3);
    expect(loaded?.state.axeTier).toBe(2);
  });

  it('sends stage gates back to Sapling Clearing on rebirth', () => {
    const state = createInitialState();
    state.unlockedRoomIndex = 8;
    state.runWood = 50_000;
    state.wood = 9999;
    state.malachite = 6;
    state.axeTier = 2;
    state.pets = [
      { id: 'pet-1', species: 'drake', rarity: 'rare', woodMult: 1.2, damageMult: 1.2, critAdd: 0 },
    ];
    state.skills.woodMult = 2;
    const result = rebirth(state);
    expect(result.ok).toBe(true);
    expect(state.unlockedRoomIndex).toBe(0);
    expect(state.wood).toBe(0);
    expect(state.workers).toBe(0);
    expect(state.malachite).toBe(6);
    expect(state.axeTier).toBe(2);
    expect(state.pets).toHaveLength(1);
    expect(state.skills.woodMult).toBe(2);
    expect(state.prestigeCrystals).toBe(result.gained);
  });
});
