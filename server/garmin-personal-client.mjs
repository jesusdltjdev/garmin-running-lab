/**
 * Garmin Running Lab v2.5 — Garmin Connect Personal API Official Client
 * Provides direct, authenticated, read-only access to athlete activities,
 * raw .FIT telemetry files, overnight HRV, sleep hypnograms, Body Battery, and vitals.
 * Uses Garmin's official personal API (https://personal.connectapi.garmin.com).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decryptApiKey, maskApiKey } from "./api-key-vault.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(__dirname, "..");
export const userHome = process.env.USERPROFILE || process.env.HOME || "";

export const BASE_URL = "https://personal.connectapi.garmin.com";
export const TOKEN_ENDPOINT = `${BASE_URL}/personalapitoken-service/personal-api/personal-api-key/token`;

/**
 * Resolves the personal API key from process.env, encrypted vault, .env file, or token directories.
 */
export function resolvePersonalApiKey({ baseDir = rootDir, homeDir = userHome } = {}) {
  if (process.env.GARMIN_PERSONAL_API_KEY && process.env.GARMIN_PERSONAL_API_KEY.trim()) {
    return process.env.GARMIN_PERSONAL_API_KEY.trim();
  }

  const candidateDirs = [
    path.join(baseDir, ".garmin_tokens"),
    homeDir ? path.join(homeDir, ".garmin_mcp_tokens") : null,
    homeDir ? path.join(homeDir, ".garminconnect") : null
  ].filter(Boolean);

  // 1. Check encrypted vault (personal_api_key.enc.json)
  for (const dir of candidateDirs) {
    const encFile = path.join(dir, "personal_api_key.enc.json");
    if (fs.existsSync(encFile)) {
      try {
        const payload = JSON.parse(fs.readFileSync(encFile, "utf-8"));
        const decrypted = decryptApiKey(payload);
        if (decrypted) return decrypted;
      } catch {}
    }
  }

  // 2. Check .env in baseDir
  const envPath = path.join(baseDir, ".env");
  if (fs.existsSync(envPath)) {
    try {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (trimmed.startsWith("GARMIN_PERSONAL_API_KEY=")) {
          const val = trimmed.slice("GARMIN_PERSONAL_API_KEY=".length).trim().replace(/^["']|["']$/g, "");
          if (val) return val;
        }
      }
    } catch {}
  }

  // 3. Check candidate token directories for personal_api_key.txt
  for (const dir of candidateDirs) {
    const keyFile = path.join(dir, "personal_api_key.txt");
    if (fs.existsSync(keyFile)) {
      try {
        const val = fs.readFileSync(keyFile, "utf-8").trim();
        if (val) return val;
      } catch {}
    }
  }

  return null;
}

/**
 * Returns safe authentication & onboarding status for the UI without exposing the raw API key.
 */
export function getPersonalAuthStatus({ baseDir = rootDir, homeDir = userHome } = {}) {
  const apiKey = resolvePersonalApiKey({ baseDir, homeDir });
  const candidateDirs = [
    path.join(baseDir, ".garmin_tokens"),
    homeDir ? path.join(homeDir, ".garmin_mcp_tokens") : null,
    homeDir ? path.join(homeDir, ".garminconnect") : null
  ].filter(Boolean);

  let hasOAuthTokens = false;
  let hasEncryptedVault = false;
  let bearerExpiresAt = null;
  let bearerCached = false;

  for (const dir of candidateDirs) {
    if (fs.existsSync(path.join(dir, "garmin_tokens.json")) || fs.existsSync(path.join(dir, "oauth2_token.json"))) {
      hasOAuthTokens = true;
    }
    if (fs.existsSync(path.join(dir, "personal_api_key.enc.json"))) {
      hasEncryptedVault = true;
    }
    const bearerFile = path.join(dir, "personal_bearer_token.json");
    if (!bearerCached && fs.existsSync(bearerFile)) {
      try {
        const b = JSON.parse(fs.readFileSync(bearerFile, "utf-8"));
        if (b.accessToken && b.expiresAt && Date.now() < b.expiresAt) {
          bearerCached = true;
          bearerExpiresAt = new Date(b.expiresAt).toISOString();
        }
      } catch {}
    }
  }

  let totalActivities = 0;
  const indexPath = path.join(baseDir, "data", "activities", "_index.json");
  if (fs.existsSync(indexPath)) {
    try {
      const idx = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
      if (Array.isArray(idx)) totalActivities = idx.length;
    } catch {}
  }

  const configured = Boolean(apiKey);
  const needsOnboarding = !configured && !hasOAuthTokens && totalActivities === 0;

  return {
    configured,
    maskedKey: apiKey ? maskApiKey(apiKey) : null,
    encryptedAtRest: hasEncryptedVault,
    bearerCached,
    bearerExpiresAt,
    hasOAuthTokens,
    totalActivities,
    needsOnboarding
  };
}

export class GarminPersonalClient {
  constructor({ apiKey = null, baseUrl = BASE_URL, tokenCacheDir = null, fetchFn = globalThis.fetch } = {}) {
    this.apiKey = apiKey || resolvePersonalApiKey();
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.fetch = fetchFn;
    this.tokenCacheDir = tokenCacheDir || path.join(rootDir, ".garmin_tokens");
    this.tokenCacheFile = path.join(this.tokenCacheDir, "personal_bearer_token.json");
    this.cachedToken = null;
    this.tokenExpiresAt = 0;
    this._loadCachedToken();
  }

  _loadCachedToken() {
    try {
      if (fs.existsSync(this.tokenCacheFile)) {
        const data = JSON.parse(fs.readFileSync(this.tokenCacheFile, "utf-8"));
        if (data.accessToken && data.expiresAt && Date.now() < data.expiresAt - 300_000) {
          this.cachedToken = data.accessToken;
          this.tokenExpiresAt = data.expiresAt;
        }
      }
    } catch {}
  }

  _saveCachedToken(accessToken, expiresInSeconds) {
    try {
      fs.mkdirSync(this.tokenCacheDir, { recursive: true });
      const expiresAt = Date.now() + (expiresInSeconds * 1000);
      const payload = {
        accessToken,
        expiresAt,
        cachedAt: new Date().toISOString()
      };
      fs.writeFileSync(this.tokenCacheFile, JSON.stringify(payload, null, 2), "utf-8");
      this.cachedToken = accessToken;
      this.tokenExpiresAt = expiresAt;
    } catch (err) {
      console.warn(`[WARN] No se pudo guardar token cache en ${this.tokenCacheFile}:`, err.message);
    }
  }

  /**
   * Retrieves a valid Bearer token, exchanging the personal API Key if needed.
   */
  async getBearerToken(forceRefresh = false) {
    if (!forceRefresh && this.cachedToken && Date.now() < this.tokenExpiresAt - 300_000) {
      return this.cachedToken;
    }

    if (!this.apiKey) {
      throw new Error(
        "Falta la clave Personal API de Garmin (GARMIN_PERSONAL_API_KEY). " +
        "Configúrala directamente desde el panel 'Conexión API' en la aplicación web."
      );
    }

    const tokenUrl = `${this.baseUrl}/personalapitoken-service/personal-api/personal-api-key/token`;
    const res = await this.fetch(tokenUrl, {
      method: "POST",
      headers: {
        "Authorization": `ApiKey ${this.apiKey}`,
        "Content-Type": "application/json"
      }
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Error al canjear Personal API Key en Garmin (${res.status} ${res.statusText}): ${errText}`);
    }

    let token = null;
    let expiresIn = 86400;

    const rawText = (await res.text()).trim();
    if (rawText.startsWith("eyJ")) {
      token = rawText;
      try {
        const parts = rawText.split(".");
        if (parts.length >= 2) {
          const payload = JSON.parse(Buffer.from(parts[1], "base64").toString("utf-8"));
          if (payload.exp) {
            expiresIn = Math.max(0, payload.exp - Math.floor(Date.now() / 1000));
          }
        }
      } catch {}
    } else {
      try {
        const json = JSON.parse(rawText);
        token = json.accessToken || json.token || rawText;
        expiresIn = json.expiresIn || json.expires_in || 86400;
      } catch {
        token = rawText;
      }
    }

    if (!token) {
      throw new Error(`Respuesta inválida del servicio de token de Garmin: ${rawText.slice(0, 100)}`);
    }

    this._saveCachedToken(token, expiresIn);
    return token;
  }

  /**
   * Generic authenticated request wrapper.
   */
  async request(endpoint, { method = "GET", params = {}, headers = {}, raw = false } = {}) {
    let token = await this.getBearerToken();
    let url = endpoint.startsWith("http") ? endpoint : `${this.baseUrl}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;

    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) query.set(k, String(v));
    }
    const qStr = query.toString();
    if (qStr) {
      url += (url.includes("?") ? "&" : "?") + qStr;
    }

    let res = await this.fetch(url, {
      method,
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/json",
        ...headers
      }
    });

    // If 401 Unauthorized, token might have been invalidated; retry once with a fresh token
    if (res.status === 401) {
      token = await this.getBearerToken(true);
      res = await this.fetch(url, {
        method,
        headers: {
          "Authorization": `Bearer ${token}`,
          "Accept": "application/json",
          ...headers
        }
      });
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Garmin Personal API Error [${res.status} ${res.statusText}] en ${url}: ${errText}`);
    }

    if (raw) {
      return res.arrayBuffer();
    }
    return res.json();
  }

  // --- Endpoints de Actividades & Telemetría ---

  async getActivities({ start = 0, limit = 20 } = {}) {
    return this.request("/activitylist-service/activities/search/activities", {
      params: { start, limit }
    });
  }

  async getActivity(activityId) {
    return this.request(`/activity-service/activity/${activityId}`);
  }

  async getActivityDetails(activityId, { maxChartSize = 2000, maxPolylineSize = 2000 } = {}) {
    return this.request(`/activity-service/activity/${activityId}/details`, {
      params: { maxChartSize, maxPolylineSize }
    });
  }

  async getActivityWorkouts(activityId) {
    return this.request(`/activity-service/activity/${activityId}/workouts`);
  }

  async downloadFitFile(activityId) {
    return this.request(`/download-service/files/activity/${activityId}`, {
      headers: { "Accept": "application/octet-stream, application/zip, */*" },
      raw: true
    });
  }

  // --- Endpoints de Recuperación & Salud Diaria ---

  async getDailySleep(dateStr) {
    return this.request("/sleep-service/sleep/dailySleep", {
      params: { date: dateStr }
    });
  }

  async getDailySleepSummaries(startDate, endDate) {
    return this.request("/sleep-service/sleep/dailySleepSummariesByDate", {
      params: { startDate, endDate }
    });
  }

  async getHrv(dateStr) {
    return this.request(`/hrv-service/hrv/${dateStr}`);
  }

  async getDailyHrvRange(fromDate, toDate) {
    return this.request(`/hrv-service/hrv/daily/${fromDate}/${toDate}`);
  }

  async getBodyBattery(startDate, endDate = startDate) {
    return this.request("/wellness-service/wellness/bodyBattery/reports/daily", {
      params: { startDate, endDate }
    });
  }

  async getDailyHeartRate(dateStr) {
    return this.request("/wellness-service/wellness/dailyHeartRate", {
      params: { date: dateStr }
    });
  }

  async getUserSummary(dateStr) {
    return this.request("/usersummary-service/usersummary/daily", {
      params: { calendarDate: dateStr }
    });
  }

  async getDailySummariesV2(startDate, endDate) {
    return this.request("/usersummary-service/v2/dailysummaries", {
      params: { startDate, endDate }
    });
  }

  async getHeartRateZones() {
    return this.request("/biometric-service/heartRateZones/v2");
  }

  async getStressDaily(startDate, endDate) {
    return this.request(`/usersummary-service/stats/stress/daily/${startDate}/${endDate}`);
  }

  async getStepsDaily(startDate, endDate) {
    return this.request(`/usersummary-service/stats/steps/daily/${startDate}/${endDate}`);
  }

  async getUserProfileSettings() {
    return this.request("/userprofile-service/userprofile/settings");
  }
}
