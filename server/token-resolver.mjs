/**
 * Garmin Running Lab v2.5 — Universal Multi-PC Token Resolver & Synchronizer
 * Automatically detects the newest OAuth session tokens across local paths
 * and project-level shared folders (synced by Google Drive across computers).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(__dirname, "..");
export const userHome = process.env.USERPROFILE || process.env.HOME || "";

export const STANDARD_TOKEN_LOCATIONS = [
  path.join(rootDir, ".garmin_tokens"),
  path.join(userHome, ".garmin_mcp_tokens"),
  path.join(userHome, ".garminconnect")
];

/**
 * Returns candidate directories ordered by freshest modification time (newest first).
 */
export function getCandidateTokenDirs() {
  const raw = [
    process.env.GARMIN_TOKEN_DIR,
    process.env.GARMINTOKENS,
    path.join(rootDir, ".garmin_tokens"),
    path.join(rootDir, "tokens"),
    path.join(rootDir, ".tokens"),
    path.join(rootDir, "data", ".tokens"),
    path.join(userHome, ".garmin_mcp_tokens"),
    path.join(userHome, ".garminconnect"),
    path.join(userHome, ".garmin"),
    process.env.APPDATA ? path.join(process.env.APPDATA, "garmin_tokens") : null,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "garminconnect") : null
  ].filter(Boolean);

  const scored = [];
  const seen = new Set();

  for (const dir of raw) {
    if (!fs.existsSync(dir)) continue;
    try {
      const real = fs.realpathSync(dir);
      if (seen.has(real)) continue;
      seen.add(real);

      const targetFile = path.join(dir, "garmin_tokens.json");
      if (fs.existsSync(targetFile)) {
        scored.push({ dir, mtime: fs.statSync(targetFile).mtimeMs, file: targetFile });
      } else {
        const files = fs.readdirSync(dir);
        const tokenFiles = files.filter((f) => f.includes("token") && f.endsWith(".json"));
        if (tokenFiles.length > 0) {
          let newestTime = 0;
          let newestFile = null;
          for (const tf of tokenFiles) {
            const p = path.join(dir, tf);
            const m = fs.statSync(p).mtimeMs;
            if (m > newestTime) {
              newestTime = m;
              newestFile = p;
            }
          }
          if (newestFile) {
            scored.push({ dir, mtime: newestTime, file: newestFile });
          }
        }
      }
    } catch {}
  }

  scored.sort((a, b) => b.mtime - a.mtime);
  return scored;
}

/**
 * Mirrors a token file to the project shared folder (.garmin_tokens)
 * and all standard local profile folders (~/.garmin_mcp_tokens, ~/.garminconnect).
 */
export function mirrorTokenFile(sourceFilePath) {
  if (!sourceFilePath || !fs.existsSync(sourceFilePath)) return;

  const statSrc = fs.statSync(sourceFilePath);

  for (const destDir of STANDARD_TOKEN_LOCATIONS) {
    try {
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }
      const destFile = path.join(destDir, "garmin_tokens.json");
      if (path.resolve(sourceFilePath) === path.resolve(destFile)) {
        continue;
      }
      if (!fs.existsSync(destFile) || fs.statSync(destFile).mtimeMs < statSrc.mtimeMs) {
        fs.copyFileSync(sourceFilePath, destFile);
      }
    } catch {}
  }
}

/**
 * Resolves the optimal token directory to use and automatically mirrors
 * the newest token to the cloud project folder (.garmin_tokens) and local folders.
 */
export function resolveTokenDir() {
  if (process.env.GARMIN_TOKEN_DIR && fs.existsSync(process.env.GARMIN_TOKEN_DIR)) {
    return process.env.GARMIN_TOKEN_DIR;
  }
  if (process.env.GARMINTOKENS && fs.existsSync(process.env.GARMINTOKENS)) {
    return process.env.GARMINTOKENS;
  }

  const scored = getCandidateTokenDirs();
  if (scored.length > 0) {
    const best = scored[0];
    mirrorTokenFile(best.file);
    return best.dir;
  }

  const fallback = path.join(rootDir, ".garmin_tokens");
  return fallback;
}
