/** Pixel radius of thumb noise that should not move the hero. */
export const JOY_DEADZONE_PX = 12;
/** Drag distance that reaches full run speed. */
export const JOY_RADIUS_PX = 80;
/** Exponent above 1 so small drags stay slow and precise. */
export const JOY_CURVE = 1.5;
/** Peak speed, about 28% under the original 6.9 units/sec. */
export const MOVE_SPEED = 4.97;

export interface StickReading {
  /** Camera-right component, -1..1 after the curve. */
  x: number;
  /** Camera-forward component, -1..1. Screen-up is positive. */
  y: number;
  knobX: number;
  knobY: number;
}

/**
 * Map a finger drag to a stick vector.
 * Drags inside the deadzone keep the knob visible but output zero.
 * Past that, magnitude follows `(t ** 1.5)` and hits 1 at the full radius.
 */
export function stickFromDrag(dx: number, dy: number): StickReading {
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return { x: 0, y: 0, knobX: 0, knobY: 0 };
  const clamped = Math.min(dist, JOY_RADIUS_PX);
  const ux = dx / dist;
  const uy = dy / dist;
  const knobX = ux * clamped;
  const knobY = uy * clamped;
  if (dist <= JOY_DEADZONE_PX) return { x: 0, y: 0, knobX, knobY };
  const span = JOY_RADIUS_PX - JOY_DEADZONE_PX;
  const t = Math.min(1, (clamped - JOY_DEADZONE_PX) / span);
  const curved = t ** JOY_CURVE;
  return { x: ux * curved, y: -uy * curved, knobX, knobY };
}
