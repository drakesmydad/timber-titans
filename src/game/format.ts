const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'] as const;

function trimFixed(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1');
}

/** Compact tycoon numbers: 1.24K, 4.8M, 2.1B, 1.5T, 3Qa. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const sign = value < 0 ? '-' : '';
  let n = Math.abs(value);
  if (n < 1000) {
    if (n >= 10) return sign + String(Math.floor(n));
    const rounded = Math.round(n * 10) / 10;
    if (rounded >= 10) return sign + '10';
    return sign + String(rounded);
  }

  let tier = 0;
  while (n >= 1000 && tier < SUFFIXES.length - 1) {
    n /= 1000;
    tier += 1;
  }

  const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2;
  let rounded = Number(n.toFixed(digits));
  if (rounded >= 1000 && tier < SUFFIXES.length - 1) {
    rounded /= 1000;
    tier += 1;
  }
  if (tier >= SUFFIXES.length - 1 && rounded >= 1000) {
    return sign + Math.abs(value).toExponential(2).replace('e+', 'e');
  }
  const digits2 = rounded >= 100 ? 0 : rounded >= 10 ? 1 : 2;
  return sign + trimFixed(rounded, digits2) + SUFFIXES[tier];
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h <= 0) return `${m}m`;
  return `${h}h ${m}m`;
}
