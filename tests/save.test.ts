import { describe, expect, it } from 'vitest';
import { SAVE_KEY } from '../src/game/balance';
import { loadGame, parseSave, saveGame, serialize } from '../src/game/save';
import { createInitialState } from '../src/game/state';
import type { KeyValueStore } from '../src/game/types';

function memory(): KeyValueStore & { dump(): Map<string, string> } {
  const data = new Map<string, string>();
  return {
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    dump: () => data,
  };
}

describe('save and load', () => {
  it('round-trips under timber-titans.v1', () => {
    expect(SAVE_KEY).toBe('timber-titans.v1');
    const state = createInitialState();
    state.wood = 12345;
    state.malachite = 7;
    state.prestigeCrystals = 4;
    state.axeTier = 2;
    state.workers = 3;
    state.heroX = 1.5;
    state.heroZ = -2;
    state.pets = [
      { id: 'pet-1', species: 'fox', rarity: 'rare', woodMult: 1.3, damageMult: 1.2, critAdd: 0.03 },
    ];
    state.equipped = ['pet-1'];
    state.skills.woodMult = 2;
    state.bossesBeaten = [1, 0, 2];

    const store = memory();
    const now = 1_700_000_000_000;
    saveGame(store, state, now);
    expect(store.getItem('timber-titans.v1')).toBeTruthy();
    const raw = store.getItem(SAVE_KEY)!;
    expect(raw).toContain('"v":1');

    const loaded = loadGame(store, now);
    expect(loaded.found).toBe(true);
    expect(loaded.offlineWood).toBe(0);
    expect(loaded.state.wood).toBe(12345);
    expect(loaded.state.malachite).toBe(7);
    expect(loaded.state.axeTier).toBe(2);
    expect(loaded.state.equipped).toEqual(['pet-1']);
    expect(loaded.state.skills.woodMult).toBe(2);
    expect(loaded.state.bossesBeaten).toEqual([1, 0, 2]);
    expect(loaded.state.heroZ).toBe(-2);
  });

  it('applies offline wood when the save is old and workers were hired', () => {
    const state = createInitialState();
    state.workers = 2;
    state.wood = 100;
    const store = memory();
    const savedAt = 1_000_000;
    saveGame(store, state, savedAt);
    const loaded = loadGame(store, savedAt + 3600 * 1000);
    expect(loaded.found).toBe(true);
    expect(loaded.elapsed).toBe(3600);
    expect(loaded.offlineWood).toBeGreaterThan(0);
    expect(loaded.state.wood).toBeCloseTo(100 + loaded.offlineWood, 4);
    expect(loaded.state.lifetimeWood).toBeCloseTo(loaded.offlineWood, 4);
  });

  it('falls back to a fresh run when the blob is corrupt', () => {
    const store = memory();
    store.setItem(SAVE_KEY, '{not json');
    const loaded = loadGame(store, 10);
    expect(loaded.found).toBe(false);
    expect(loaded.state.wood).toBe(createInitialState().wood);
    expect(parseSave('{"v":2,"state":{}}')).toBeNull();
    expect(parseSave(null)).toBeNull();
  });

  it('drops invalid pets but keeps the rest of a v1 blob', () => {
    const state = createInitialState();
    const raw = serialize(state, 50);
    const parsed = JSON.parse(raw) as { state: { pets: unknown[] } };
    parsed.state.pets = [{ id: 'nope', species: 'dragon', rarity: 'common' }, state.pets[0]];
    const store = memory();
    store.setItem(SAVE_KEY, JSON.stringify({ v: 1, savedAt: 50, state: parsed.state }));
    const loaded = loadGame(store, 50);
    expect(loaded.found).toBe(true);
    expect(loaded.state.pets).toEqual([]);
  });
});
