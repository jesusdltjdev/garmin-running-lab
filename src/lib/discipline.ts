import type { ActivityCatalogItem } from "../types/telemetry";

/** Filtro global multideporte: vista combinada (triatlón) o una disciplina concreta. */
export type DisciplineFilter = "all" | "running" | "cycling" | "swimming";

export const DISCIPLINE_OPTIONS: Array<{ value: DisciplineFilter; label: string }> = [
  { value: "all", label: "Triatlón" },
  { value: "running", label: "Carrera" },
  { value: "cycling", label: "Ciclismo" },
  { value: "swimming", label: "Natación" }
];

/** Clasifica una actividad en disciplina (usa `discipline` del catálogo o deduce por `activity_type`). */
export function resolveDiscipline(act: Pick<ActivityCatalogItem, "activity_type" | "discipline">): string {
  if (act.discipline) return String(act.discipline);
  const s = String(act.activity_type || "").toLowerCase();
  if (s.includes("run")) return "running";
  if (s.includes("cycl") || s.includes("bik")) return "cycling";
  if (s.includes("swim")) return "swimming";
  if (s.includes("strength")) return "strength";
  return "other";
}

/** `all` agrupa solo las 3 disciplinas de resistencia del triatlón. */
export function matchesDiscipline(
  act: Pick<ActivityCatalogItem, "activity_type" | "discipline">,
  filter: DisciplineFilter
): boolean {
  const d = resolveDiscipline(act);
  if (filter === "all") return d === "running" || d === "cycling" || d === "swimming";
  return d === filter;
}
