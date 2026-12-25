import assert from 'node:assert/strict';

// All scenarios reuse the same delivered egg. Damage is an absolute fraction of shell integrity.
export function hatchOutcome({I, A, H, Y}, coefficient, damage = 0) {
  assert([I, A, H, Y, coefficient, damage].every(Number.isFinite));
  const wear = 1.5 * Math.max(0, 1 - Math.max(0, I - damage) / 0.75) ** 2 * coefficient;
  const breach = A <= 0 ? 0 : wear ? A / wear : Infinity;
  const threshold = 0.8 + 0.1 * (1 - Math.min(1, H / 50)) + 0.05 * (1 - Math.min(1, Y / 0.78));
  if (breach >= 1 - 1e-10) return 'normal';
  if (breach >= threshold - 1e-10) return 'early';
  return breach + 0.12 >= threshold - 1e-10 ? 'saved' : 'failed';
}
