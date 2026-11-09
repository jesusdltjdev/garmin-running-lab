import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");

function readJsonSafe(filepath, fallback = null) {
  try {
    if (!fs.existsSync(filepath)) return fallback;
    return JSON.parse(fs.readFileSync(filepath, "utf8"));
  } catch {
    return fallback;
  }
}

export const MCP_TOOLS = [
  {
    name: "get_athlete_overview",
    description: "Devuelve el perfil fisiológico, umbrales basales (LTHR, LTP, rFTP, CS, VO2max) y estado de carga actual del atleta.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "get_activities",
    description: "Lista las actividades y carreras registradas en la base de datos local con filtros por deporte y fecha (sin coordenadas GPS pesadas).",
    inputSchema: {
      type: "object",
      properties: {
        sport: {
          type: "string",
          enum: ["all", "running", "cycling", "swimming", "strength"],
          description: "Filtrar por tipo de deporte"
        },
        limit: {
          type: "number",
          description: "Número máximo de actividades a devolver (por defecto 15)"
        }
      }
    }
  },
  {
    name: "get_activity_details",
    description: "Obtiene el detalle atómico completo de una sesión (splits tipados, Running Dynamics, métricas de ciclismo/natación, zonas FC y clima).",
    inputSchema: {
      type: "object",
      properties: {
        activity_id: {
          type: "string",
          description: "ID de la actividad en Garmin"
        }
      },
      required: ["activity_id"]
    }
  },
  {
    name: "get_daily_recovery",
    description: "Obtiene la biometría y recuperación de una fecha concreta (sueño, hipnograma, VFC/HRV nocturna, Body Battery y pulso en reposo).",
    inputSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Fecha en formato YYYY-MM-DD"
        }
      },
      required: ["date"]
    }
  },
  {
    name: "get_training_load_pmc",
    description: "Devuelve el modelo Impulso-Respuesta Banister PMC actual (CTL, ATL, TSB, Ramp Rate y ratio ACWR desacoplado).",
    inputSchema: {
      type: "object",
      properties: {}
    }
  }
];

export async function handleMcpToolCall(name, args = {}) {
  switch (name) {
    case "get_athlete_overview": {
      const profile = readJsonSafe(path.join(dataDir, "athlete", "profile.json"), {});
      const syncState = readJsonSafe(path.join(dataDir, "sync_state.json"), {});
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                profile: profile.thresholds || {},
                critical_speed: profile.critical_speed || {},
                vo2_max: profile.vo2_max || {},
                load_focus_4w: profile.load_focus_4w || {},
                last_synced_at: syncState.last_synced_at || null
              },
              null,
              2
            )
          }
        ]
      };
    }

    case "get_activities": {
      const limit = Number(args.limit) || 15;
      const sport = args.sport || "all";
      let catalog = readJsonSafe(path.join(dataDir, "activities", "_index.json"), []);

      if (sport !== "all") {
        catalog = catalog.filter((a) => {
          const type = String(a.activity_type || "").toLowerCase();
          if (sport === "running") return type.includes("run");
          if (sport === "cycling") return type.includes("cycl") || type.includes("bik");
          if (sport === "swimming") return type.includes("swim");
          if (sport === "strength") return type.includes("strength");
          return true;
        });
      }

      const results = catalog.slice(0, limit).map((a) => ({
        activity_id: a.activity_id,
        name: a.name,
        date: String(a.start_time || "").slice(0, 10),
        sport: a.activity_type,
        distance_km: a.distance_km,
        duration_min: a.duration_min,
        avg_pace: a.avg_pace,
        avg_hr: a.avg_heart_rate,
        avg_power: a.avg_power,
        training_effect: a.training_effect_label
      }));

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ count: results.length, activities: results }, null, 2)
          }
        ]
      };
    }

    case "get_activity_details": {
      const aid = String(args.activity_id);
      const act = readJsonSafe(path.join(dataDir, "activities", `${aid}.json`), null);
      if (!act) {
        return {
          isError: true,
          content: [{ type: "text", text: `Actividad ${aid} no encontrada en la base de datos local.` }]
        };
      }

      // Return clean session without giant gps stream
      const clean = { ...act };
      delete clean.route_preview;

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(clean, null, 2)
          }
        ]
      };
    }

    case "get_daily_recovery": {
      const date = String(args.date);
      const daily = readJsonSafe(path.join(dataDir, "daily", `${date}.json`), null);
      if (!daily) {
        return {
          isError: true,
          content: [{ type: "text", text: `No hay registros de salud para la fecha ${date}.` }]
        };
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(daily, null, 2)
          }
        ]
      };
    }

    case "get_training_load_pmc": {
      const historyCsv = path.join(dataDir, "history.csv");
      if (!fs.existsSync(historyCsv)) {
        return {
          isError: true,
          content: [{ type: "text", text: "No hay historial CSV disponible para calcular PMC." }]
        };
      }
      const lines = fs.readFileSync(historyCsv, "utf8").trim().split("\n");
      const headers = lines[0].split(",");
      const latestRows = lines.slice(-7).map((line) => {
        const parts = line.split(",");
        const obj = {};
        headers.forEach((h, i) => {
          obj[h.trim()] = parts[i]?.trim();
        });
        return obj;
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ pmc_recent_7d: latestRows }, null, 2)
          }
        ]
      };
    }

    default:
      return {
        isError: true,
        content: [{ type: "text", text: `Herramienta MCP desconocida: ${name}` }]
      };
  }
}
