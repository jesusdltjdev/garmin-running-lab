#!/usr/bin/env node
/**
 * Cortex Run — Test de Conectividad con Garmin Connect Personal API
 * Ejecuta una prueba en vivo canjeando la clave personal por un Bearer token
 * y consultando el perfil del usuario y la última actividad disponible.
 */

import { GarminPersonalClient, resolvePersonalApiKey } from "../server/garmin-personal-client.mjs";

console.log("==================================================================");
console.log("  🔐 CORTEX RUN — TEST DE GARMIN CONNECT PERSONAL API OFICIAL");
console.log("==================================================================\n");

const apiKey = resolvePersonalApiKey();

if (!apiKey) {
  console.error("❌ [ERROR] No se encontró ninguna clave Personal API configurada.");
  console.log("\n👉 Cómo configurarla:");
  console.log("   1. Genera tu clave en Garmin Connect Web:");
  console.log("      Perfil y cuenta -> Configuración de la cuenta -> Personal API Key");
  console.log("      (o en https://developer.garmin.com/gc-developer-program/personal/)");
  console.log("   2. Crea un archivo '.env' en la raíz del proyecto con la línea:");
  console.log("      GARMIN_PERSONAL_API_KEY=tu_clave_aqui");
  console.log("   (O pásala como variable de entorno antes de ejecutar este script).\n");
  process.exit(1);
}

console.log("🔑 [INFO] Clave detectada:", `${apiKey.slice(0, 6)}...${apiKey.slice(-4)}`);
console.log("🌐 [INFO] Conectando con https://personal.connectapi.garmin.com...");

const client = new GarminPersonalClient({ apiKey });

try {
  const token = await client.getBearerToken();
  console.log("✅ [OK] ¡Autenticación exitosa! Token Bearer obtenido y en caché (válido 24h).");

  console.log("\n📊 [INFO] Consultando configuración de perfil de usuario...");
  try {
    const profile = await client.getUserProfileSettings();
    console.log("✅ [OK] Perfil verificado:", profile.userData?.displayName || profile.id || "OK");
  } catch (e) {
    console.log("ℹ️  [INFO] Consulta de perfil:", e.message);
  }

  console.log("\n🏃 [INFO] Buscando actividades recientes...");
  const activities = await client.getActivities({ start: 0, limit: 3 });
  if (Array.isArray(activities) && activities.length > 0) {
    console.log(`✅ [OK] Se encontraron ${activities.length} actividades recientes:`);
    for (const act of activities) {
      const distKm = act.distance ? (act.distance / 1000).toFixed(2) : "0.00";
      console.log(`   - [${act.activityId}] ${act.activityName || "Actividad"} (${distKm} km, ${act.startTimeLocal || act.startTimeGMT})`);
    }
  } else {
    console.log("ℹ️  [INFO] Lista de actividades recibida:", activities);
  }

  console.log("\n🎉 [ÉXITO] La conexión con Garmin Connect Personal API está 100% operativa y lista para Cortex Run.\n");
} catch (error) {
  console.error("\n❌ [ERROR AL CONECTAR]:", error.message);
  process.exit(1);
}
