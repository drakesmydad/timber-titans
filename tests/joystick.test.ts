import { describe, expect, it } from 'vitest';
import { JOY_CURVE, JOY_DEADZONE_PX, JOY_RADIUS_PX, MOVE_SPEED, stickFromDrag } from '../src/game/joystick';

describe('joystick response', () => {
  it('treats a 12px thumb shift as a deadzone', () => {
    expect(JOY_DEADZONE_PX).toBe(12);
    const inside = stickFromDrag(8, -6);
    expect(inside.x).toBe(0);
    expect(inside.y).toBe(0);
    expect(Math.hypot(inside.knobX, inside.knobY)).toBeCloseTo(10);

    const edge = stickFromDrag(JOY_DEADZONE_PX, 0);
    expect(edge.x).toBe(0);
    expect(edge.y).toBe(0);
  });

  it('uses a 1.5 curve so half a drag is slower than linear, and 80px is full speed', () => {
    expect(JOY_CURVE).toBe(1.5);
    expect(JOY_RADIUS_PX).toBe(80);
    const span = JOY_RADIUS_PX - JOY_DEADZONE_PX;
    const half = stickFromDrag(JOY_DEADZONE_PX + span / 2, 0);
    expect(half.x).toBeCloseTo(0.5 ** JOY_CURVE);
    expect(half.x).toBeLessThan(0.5);
    expect(half.y).toBeCloseTo(0);

    const full = stickFromDrag(JOY_RADIUS_PX, 0);
    expect(full.x).toBeCloseTo(1);
    expect(full.y).toBeCloseTo(0);

    const past = stickFromDrag(140, 0);
    expect(past.x).toBeCloseTo(1);
    expect(past.knobX).toBeCloseTo(JOY_RADIUS_PX);

    const up = stickFromDrag(0, -JOY_RADIUS_PX);
    expect(up.y).toBeCloseTo(1);
    expect(up.x).toBeCloseTo(0);
  });

  it('keeps peak run speed about 25–30% under the old 6.9', () => {
    const previous = 6.9;
    expect(MOVE_SPEED / previous).toBeGreaterThan(0.7);
    expect(MOVE_SPEED / previous).toBeLessThan(0.75);
  });
});