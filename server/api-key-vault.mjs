/**
 * Cortex Run — Secure Local API Key Vault (AES-256-GCM)
 * Manages encryption at rest, masking, validation, and persistence of the athlete's
 * Garmin Connect Personal API Key on the local machine without exposing raw secrets to the UI.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(__dirname, "..");
export const userHome = process.env.USERPROFILE || process.env.HOME || os.homedir() || "";

const VAULT_ALGO = "aes-256-gcm";
const VAULT_VERSION = 1;

/**
 * Derives a deterministic 256-bit machine-bound key using scrypt so encrypted keys
 * on disk are bound to the local OS user & host environment.
 */
function deriveMachineKey(saltBuffer) {
  const machineSecret = [
    "cortex-run-local-vault-v1",
    os.hostname() || "local-host",
    os.userInfo()?.username || "local-athlete",
    os.platform(),
    os.arch()
  ].join("::");
  return crypto.scryptSync(machineSecret, saltBuffer, 32);
}

/**
 * Encrypts a plaintext API key using AES-256-GCM.
 */
export function encryptApiKey(plainKey) {
  const clean = String(plainKey || "").trim();
  if (!clean) throw new Error("La clave API no puede estar vacía.");
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveMachineKey(salt);
  const cipher = crypto.createCipheriv(VAULT_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    version: VAULT_VERSION,
    algo: VAULT_ALGO,
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
    updatedAt: new Date().toISOString()
  };
}

/**
 * Decrypts an AES-256-GCM vault payload back into the plaintext API key.
 */
export function decryptApiKey(vaultPayload) {
  if (!vaultPayload || typeof vaultPayload !== "object") return null;
  try {
    const salt = Buffer.from(vaultPayload.salt, "base64");
    const iv = Buffer.from(vaultPayload.iv, "base64");
    const tag = Buffer.from(vaultPayload.tag, "base64");
    const ciphertext = Buffer.from(vaultPayload.ciphertext, "base64");
    const key = deriveMachineKey(salt);
    const decipher = crypto.createDecipheriv(VAULT_ALGO, key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const plain = decrypted.toString("utf8").trim();
    return plain || null;
  } catch {
    return null;
  }
}

/**
 * Masks an API key for safe display in the UI (e.g. "95e2•••••••cf33").
 */
export function maskApiKey(apiKey) {
  const clean = String(apiKey || "").trim();
  if (!clean) return null;
  if (clean.length <= 8) {
    return `${clean.slice(0, 2)}••••${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}

/**
 * Validates that an API key string has a plausible format before hitting the network.
 */
export function isValidApiKeyFormat(apiKey) {
  if (typeof apiKey !== "string") return false;
  const trimmed = apiKey.trim();
  if (trimmed.length < 12 || trimmed.length > 512) return false;
  if (/\s/.test(trimmed)) return false;
  return true;
}

/**
 * Saves the Personal API Key securely to the local encrypted vault and mirrors it
 * to the local token directory so both Node.js and Python collectors can use it.
 */
export function savePersonalApiKey(apiKey, { baseDir = rootDir, homeDir = userHome } = {}) {
  const clean = String(apiKey || "").trim();
  if (!isValidApiKeyFormat(clean)) {
    throw new Error("Formato de clave API inválido. Verifica que no tenga espacios y sea una clave completa de Garmin Connect.");
  }

  const encryptedPayload = encryptApiKey(clean);
  const dirs = [
    path.join(baseDir, ".garmin_tokens"),
    homeDir ? path.join(homeDir, ".garminconnect") : null
  ].filter(Boolean);

  for (const dir of dirs) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const vaultFile = path.join(dir, "personal_api_key.enc.json");
      fs.writeFileSync(vaultFile, JSON.stringify(encryptedPayload, null, 2), { encoding: "utf8", mode: 0o600 });
      // Also write personal_api_key.txt with restricted permissions for Python collector compatibility
      const txtFile = path.join(dir, "personal_api_key.txt");
      fs.writeFileSync(txtFile, `${clean}\n`, { encoding: "utf8", mode: 0o600 });
    } catch (err) {
      console.warn(`[Vault] No se pudo guardar la clave en ${dir}:`, err.message);
    }
  }

  // Update in-memory environment variable for immediate use
  process.env.GARMIN_PERSONAL_API_KEY = clean;

  return {
    saved: true,
    maskedKey: maskApiKey(clean),
    updatedAt: encryptedPayload.updatedAt
  };
}

/**
 * Clears the stored Personal API Key and cached Bearer tokens from disk and memory.
 */
export function clearPersonalApiKey({ baseDir = rootDir, homeDir = userHome } = {}) {
  delete process.env.GARMIN_PERSONAL_API_KEY;

  const dirs = [
    path.join(baseDir, ".garmin_tokens"),
    homeDir ? path.join(homeDir, ".garmin_mcp_tokens") : null,
    homeDir ? path.join(homeDir, ".garminconnect") : null
  ].filter(Boolean);

  const filesToRemove = [
    "personal_api_key.enc.json",
    "personal_api_key.txt",
    "personal_bearer_token.json"
  ];

  for (const dir of dirs) {
    for (const fname of filesToRemove) {
      const target = path.join(dir, fname);
      try {
        if (fs.existsSync(target)) fs.unlinkSync(target);
      } catch {}
    }
  }

  // Also strip GARMIN_PERSONAL_API_KEY from .env if present
  const envPath = path.join(baseDir, ".env");
  if (fs.existsSync(envPath)) {
    try {
      const lines = fs.readFileSync(envPath, "utf8").split("\n");
      const filtered = lines.filter((l) => !l.trim().startsWith("GARMIN_PERSONAL_API_KEY="));
      fs.writeFileSync(envPath, filtered.join("\n"), "utf8");
    } catch {}
  }

  return { cleared: true };
}
