/**
 * Garmin Running Lab v2.0 — Core Statistical & Mathematical Utilities
 */

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export function round(val, decimals = 2) {
  if (val === null || val === undefined || Number.isNaN(Number(val)) || !Number.isFinite(Number(val))) {
    return null;
  }
  const factor = 10 ** decimals;
  return Math.round(Number(val) * factor) / factor;
}

export function mean(values) {
  const valid = values.filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export function stdDev(values, sample = false) {
  const valid = values.filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
  if (valid.length < (sample ? 2 : 1)) return 0;
  const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
  const sqDiffs = valid.reduce((acc, v) => acc + (v - avg) ** 2, 0);
  return Math.sqrt(sqDiffs / (sample ? valid.length - 1 : valid.length));
}

export function linearRegression(xs, ys) {
  const pairs = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
    const x = Number(xs[i]);
    const y = Number(ys[i]);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      pairs.push([x, y]);
    }
  }
  const n = pairs.length;
  if (n < 2) {
    return { slope: 0, intercept: 0, r: 0, r2: 0, n };
  }

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  let sumYY = 0;

  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumXX += x * x;
    sumYY += y * y;
  }

  const denomX = n * sumXX - sumX * sumX;
  const denomY = n * sumYY - sumY * sumY;
  if (Math.abs(denomX) < 1e-12) {
    return { slope: 0, intercept: sumY / n, r: 0, r2: 0, n };
  }

  const slope = (n * sumXY - sumX * sumY) / denomX;
  const intercept = (sumY - slope * sumX) / n;
  const denomR = Math.sqrt(denomX * denomY);
  const r = denomR > 1e-12 ? clamp((n * sumXY - sumX * sumY) / denomR, -1, 1) : 0;
  const r2 = r * r;

  return {
    slope,
    intercept,
    r: round(r, 4),
    r2: round(r2, 4),
    n
  };
}

export function formatPaceSeconds(secPerKm, withUnit = true) {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return "N/A";
  let mins = Math.floor(secPerKm / 60);
  let secs = Math.round(secPerKm % 60);
  if (secs === 60) {
    mins += 1;
    secs = 0;
  }
  return `${mins}:${String(secs).padStart(2, "0")}${withUnit ? " /km" : ""}`;
}

export const formatPaceMinKm = formatPaceSeconds;

export function formatPaceFromSpeed(speedMps, withUnit = true) {
  if (!speedMps || !Number.isFinite(speedMps) || speedMps <= 0) return "N/A";
  return formatPaceSeconds(1000 / speedMps, withUnit);
}

export function formatDuration(seconds, compact = false) {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "N/A";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (compact) {
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    return `${m}:${String(s).padStart(2, "0")}`;
  }
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  }
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

export function dateDiffDays(dateStrA, dateStrB) {
  const a = new Date(`${dateStrA.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${dateStrB.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export function generateDateSeries(startDateStr, endDateStr) {
  const out = [];
  const cur = new Date(`${startDateStr.slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${endDateStr.slice(0, 10)}T00:00:00Z`);
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}
