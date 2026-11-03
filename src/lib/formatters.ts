export function formatSecToPace(secPerKm: number | null | undefined, withUnit = false): string {
  if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return "—";
  let m = Math.floor(secPerKm / 60);
  let s = Math.round(secPerKm % 60);
  if (s === 60) {
    m += 1;
    s = 0;
  }
  return `${m}:${String(s).padStart(2, "0")}${withUnit ? " /km" : ""}`;
}

export function formatDurationSec(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "—";
  const tot = Math.round(seconds);
  const h = Math.floor(tot / 3600);
  const m = Math.floor((tot % 3600) / 60);
  const s = tot % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

export function formatDateEs(dateStr: string | null | undefined, includeYear = false): string {
  if (!dateStr) return "—";
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return dateStr;
  const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const mIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  return includeYear ? `${day} ${months[mIdx] || parts[1]} ${parts[0]}` : `${day} ${months[mIdx] || parts[1]}`;
}

export function formatSportLabel(typeKey: string): string {
  const t = (typeKey || "").toLowerCase();
  if (t.includes("track")) return "Pista";
  if (t.includes("trail")) return "Trail";
  if (t.includes("treadmill")) return "Cinta";
  if (t.includes("run")) return "Carrera";
  if (t.includes("swim")) return "Natación";
  if (t.includes("strength")) return "Fuerza";
  if (t.includes("breath")) return "Respiración";
  if (t.includes("walk")) return "Caminata";
  if (t.includes("cycl") || t.includes("bike")) return "Ciclismo";
  return typeKey || "Actividad";
}

export function trafficLightColors(light: string) {
  if (light === "ROJO") {
    return {
      bg: "bg-rose-500/12",
      border: "border-rose-500/35",
      text: "text-rose-400",
      dot: "bg-rose-500",
      hex: "#f43f5e"
    };
  }
  if (light === "AMARILLO") {
    return {
      bg: "bg-amber-500/12",
      border: "border-amber-500/35",
      text: "text-amber-400",
      dot: "bg-amber-400",
      hex: "#f59e0b"
    };
  }
  return {
    bg: "bg-emerald-500/12",
    border: "border-emerald-500/35",
    text: "text-emerald-400",
    dot: "bg-emerald-400",
    hex: "#10b981"
  };
}

export function buildSvgPathFromCoords(coords: Array<[number, number]>, width = 180, height = 90, pad = 8): string {
  if (!coords || coords.length < 2) return "";
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;

  for (const [lat, lon] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }

  const latSpan = Math.max(1e-5, maxLat - minLat);
  const lonSpan = Math.max(1e-5, maxLon - minLon);
  const cosLat = Math.cos(((minLat + maxLat) * 0.5 * Math.PI) / 180);
  const adjLonSpan = lonSpan * cosLat;

  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const scale = Math.min(innerW / adjLonSpan, innerH / latSpan);

  const offsetX = pad + (innerW - adjLonSpan * scale) / 2;
  const offsetY = pad + (innerH - latSpan * scale) / 2;

  return coords
    .map(([lat, lon], idx) => {
      const x = offsetX + (lon - minLon) * cosLat * scale;
      const y = height - (offsetY + (lat - minLat) * scale);
      return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}
