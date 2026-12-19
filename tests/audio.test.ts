import { afterEach, describe, expect, it, vi } from 'vitest';
import { haptic, isMuted, playSfx, setMuted, toggleMuted } from '../src/audio';

afterEach(() => {
  setMuted(false);
  vi.unstubAllGlobals();
});

describe('audio mute', () => {
  it('persists the muted flag under timber-titans.v1.muted', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });
    expect(isMuted()).toBe(false);
    setMuted(true);
    expect(store.get('timber-titans.v1.muted')).toBe('1');
    expect(isMuted()).toBe(true);
    expect(toggleMuted()).toBe(false);
    expect(store.get('timber-titans.v1.muted')).toBe('0');
    expect(isMuted()).toBe(false);
  });

  it('plays and vibrates without throwing when audio APIs are missing', () => {
    expect(() => {
      playSfx('chop');
      playSfx('crit');
      playSfx('fell');
      playSfx('upgrade');
      playSfx('auto');
      playSfx('hatch');
      playSfx('hatch-rare');
      playSfx('gate');
      playSfx('boss');
      playSfx('burst');
      playSfx('victory');
      playSfx('prestige');
      haptic(12);
      haptic([8, 20, 12]);
    }).not.toThrow();
  });

  it('skips haptics while muted and no-ops when vibrate is absent', () => {
    const calls: Array<number | number[]> = [];
    vi.stubGlobal('navigator', {
      vibrate: (pattern: number | number[]) => {
        calls.push(pattern);
        return true;
      },
    });
    haptic(14);
    expect(calls).toEqual([14]);
    setMuted(true);
    haptic([10, 20]);
    expect(calls).toEqual([14]);
    setMuted(false);
    vi.stubGlobal('navigator', {});
    expect(() => haptic(8)).not.toThrow();
  });
});
