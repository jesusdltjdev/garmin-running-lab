import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  GarminPersonalClient,
  resolvePersonalApiKey,
  getPersonalAuthStatus
} from "../server/garmin-personal-client.mjs";
import {
  encryptApiKey,
  decryptApiKey,
  maskApiKey,
  isValidApiKeyFormat,
  savePersonalApiKey,
  clearPersonalApiKey
} from "../server/api-key-vault.mjs";
import {
  extract1HzStreamFromDetails,
  synthesizeSplitsAndZonesFromStream
} from "../server/personal-api-sync.mjs";

describe("Garmin Connect Personal API Client, AES-256-GCM Vault & Sync Engine", () => {
  function makeTempDir() {
    return fs.mkdtempSync(path.join(os.tmpdir(), "garmin-personal-test-"));
  }

  test("resolvePersonalApiKey returns value from env variable", () => {
    const prev = process.env.GARMIN_PERSONAL_API_KEY;
    try {
      process.env.GARMIN_PERSONAL_API_KEY = "test_api_key_12345";
      assert.equal(resolvePersonalApiKey(), "test_api_key_12345");
    } finally {
      if (prev !== undefined) process.env.GARMIN_PERSONAL_API_KEY = prev;
      else delete process.env.GARMIN_PERSONAL_API_KEY;
    }
  });

  test("AES-256-GCM API Key Vault encrypts, decrypts, masks, saves, and clears safely", () => {
    const tmpBase = makeTempDir();
    const tmpHome = makeTempDir();
    const prevEnv = process.env.GARMIN_PERSONAL_API_KEY;
    delete process.env.GARMIN_PERSONAL_API_KEY;

    try {
      const secretKey = "95e20ce3-b053-4403-ae78-a73f22f7cf33";
      assert.equal(isValidApiKeyFormat(secretKey), true);
      assert.equal(isValidApiKeyFormat("short"), false);
      assert.equal(isValidApiKeyFormat("has spaces inside key"), false);

      const enc = encryptApiKey(secretKey);
      assert.equal(enc.algo, "aes-256-gcm");
      assert.notEqual(enc.ciphertext, secretKey);
      assert.equal(decryptApiKey(enc), secretKey);

      // Tampering with ciphertext must fail authentication tag check
      const tampered = { ...enc, ciphertext: Buffer.from("tampered").toString("base64") };
      assert.equal(decryptApiKey(tampered), null);

      // Initially unconfigured & needsOnboarding = true
      const statusBefore = getPersonalAuthStatus({ baseDir: tmpBase, homeDir: tmpHome });
      assert.equal(statusBefore.configured, false);
      assert.equal(statusBefore.needsOnboarding, true);

      // Save to vault
      const saved = savePersonalApiKey(secretKey, { baseDir: tmpBase, homeDir: tmpHome });
      assert.equal(saved.saved, true);
      assert.equal(saved.maskedKey, "95e2••••••••cf33");
      assert.equal(maskApiKey(secretKey), "95e2••••••••cf33");

      // Delete from env so resolvePersonalApiKey reads from encrypted disk vault
      delete process.env.GARMIN_PERSONAL_API_KEY;
      const resolvedFromDisk = resolvePersonalApiKey({ baseDir: tmpBase, homeDir: tmpHome });
      assert.equal(resolvedFromDisk, secretKey);

      const statusAfter = getPersonalAuthStatus({ baseDir: tmpBase, homeDir: tmpHome });
      assert.equal(statusAfter.configured, true);
      assert.equal(statusAfter.encryptedAtRest, true);
      assert.equal(statusAfter.maskedKey, "95e2••••••••cf33");
      assert.equal(statusAfter.needsOnboarding, false);

      // Clear key
      clearPersonalApiKey({ baseDir: tmpBase, homeDir: tmpHome });
      assert.equal(resolvePersonalApiKey({ baseDir: tmpBase, homeDir: tmpHome }), null);
    } finally {
      if (prevEnv !== undefined) process.env.GARMIN_PERSONAL_API_KEY = prevEnv;
      else delete process.env.GARMIN_PERSONAL_API_KEY;
    }
  });

  test("getBearerToken exchanges ApiKey and handles plain-text JWT tokens", async () => {
    const tmp = makeTempDir();
    let tokenRequestsCount = 0;
    const sampleJwt = "eyJhbGciOiJub25lIn0.eyJleHAiOjE5OTk5OTk5OTl9.sig";

    const mockFetch = async (url, options) => {
      if (url.includes("/personal-api-key/token")) {
        tokenRequestsCount++;
        assert.equal(options.headers.Authorization, "ApiKey valid_secret_key");
        return {
          ok: true,
          status: 200,
          text: async () => sampleJwt
        };
      }
      return { ok: false, status: 404 };
    };

    const client = new GarminPersonalClient({
      apiKey: "valid_secret_key",
      tokenCacheDir: tmp,
      fetchFn: mockFetch
    });

    const token1 = await client.getBearerToken();
    assert.equal(token1, sampleJwt);
    assert.equal(tokenRequestsCount, 1);

    // Second call reads from disk/memory cache
    const token2 = await client.getBearerToken();
    assert.equal(token2, sampleJwt);
    assert.equal(tokenRequestsCount, 1);
  });

  test("client performs authenticated request with Bearer header and handles query params", async () => {
    const tmp = makeTempDir();
    const requestedUrls = [];
    const mockFetch = async (url, options) => {
      if (url.includes("/personal-api-key/token")) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ accessToken: "test_bearer_xyz", expiresIn: 3600 })
        };
      }

      requestedUrls.push({ url, headers: options.headers });
      if (url.includes("/activitylist-service/activities/search/activities")) {
        return {
          ok: true,
          status: 200,
          json: async () => [{ activityId: 101, activityName: "Rodaje Z2" }]
        };
      }
      if (url.includes("/hrv-service/hrv/2026-11-10")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ hrvSummary: { weeklyAvg: 58, baselineLowUpper: 50 } })
        };
      }
      if (url.includes("/sleep-service/sleep/dailySleep")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ sleepTimeSeconds: 28800 })
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    };

    const client = new GarminPersonalClient({
      apiKey: "test_key",
      tokenCacheDir: tmp,
      fetchFn: mockFetch
    });

    const activities = await client.getActivities({ start: 0, limit: 5 });
    assert.equal(activities.length, 1);
    assert.equal(activities[0].activityName, "Rodaje Z2");
    assert.equal(requestedUrls[0].headers.Authorization, "Bearer test_bearer_xyz");
    assert.ok(requestedUrls[0].url.includes("start=0&limit=5"));

    const hrv = await client.getHrv("2026-11-10");
    assert.equal(hrv.hrvSummary.weeklyAvg, 58);

    const sleep = await client.getDailySleep("2026-11-10");
    assert.equal(sleep.sleepTimeSeconds, 28800);
    assert.ok(requestedUrls.some((r) => r.url.includes("date=2026-11-10")));
  });

  test("client auto-refreshes token on 401 Unauthorized", async () => {
    const tmp = makeTempDir();
    let tokenFetchCount = 0;
    let activityCallCount = 0;

    const mockFetch = async (url, options) => {
      if (url.includes("/personal-api-key/token")) {
        tokenFetchCount++;
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ accessToken: `token_v${tokenFetchCount}`, expiresIn: 3600 })
        };
      }

      if (url.includes("/activity-service/activity/123")) {
        activityCallCount++;
        if (options.headers.Authorization === "Bearer token_v1") {
          return {
            ok: false,
            status: 401,
            statusText: "Unauthorized",
            text: async () => "Token expired"
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ activityId: 123, status: "OK" })
        };
      }

      return { ok: true, status: 200, json: async () => ({}) };
    };

    const client = new GarminPersonalClient({
      apiKey: "test_key",
      tokenCacheDir: tmp,
      fetchFn: mockFetch
    });

    const res = await client.getActivity(123);
    assert.equal(res.activityId, 123);
    assert.equal(tokenFetchCount, 2); // Initial token + refresh after 401
    assert.equal(activityCallCount, 2);
  });

  test("extract1HzStreamFromDetails & synthesizeSplitsAndZonesFromStream build 1km splits and HR/Power zones", () => {
    const detailsRaw = {
      metricDescriptors: [
        { key: "sumElapsedDuration", metricsIndex: 0 },
        { key: "sumDistance", metricsIndex: 1 },
        { key: "directLatitude", metricsIndex: 2 },
        { key: "directLongitude", metricsIndex: 3 },
        { key: "directHeartRate", metricsIndex: 4 },
        { key: "directPower", metricsIndex: 5 },
        { key: "directDoubleCadence", metricsIndex: 6 },
        { key: "directElevation", metricsIndex: 7 }
      ],
      activityDetailMetrics: Array.from({ length: 120 }, (_, idx) => ({
        metrics: [
          idx * 5,             // elapsed_s (0..595s)
          idx * 18,            // distance_m (0..2142m -> 2 full 1km splits + partial)
          37.176 + idx * 0.0001,
          -3.598 + idx * 0.0001,
          155 + (idx % 20),    // hr_bpm
          310 + (idx % 30),    // power_w
          174,                 // cadence_spm
          680 + idx * 0.2
        ]
      }))
    };

    const stream = extract1HzStreamFromDetails(detailsRaw, "999001");
    assert.ok(stream);
    assert.equal(stream.sample_count, 120);
    assert.equal(stream.channels.lat.length, 120);

    const synth = synthesizeSplitsAndZonesFromStream(stream, { z1_floor: 117, z2_floor: 145, z3_floor: 161, z4_floor: 169, z5_floor: 181 }, 340, false);
    assert.ok(synth.splits.length >= 2);
    assert.equal(synth.splits[0].split_index, 1);
    assert.ok(synth.splits[0].pace_min_km?.includes("/km"));
    assert.equal(synth.hrZones.length, 5);
    assert.equal(synth.powerZones.length, 5);
  });

  test("Self-extracting Beta installer Cortex-Run-Beta-Setup.exe extracts clean, zero-credential workspace", async () => {
    const { execFileSync } = await import("node:child_process");
    const setupExe = path.resolve(process.cwd(), "Cortex-Run-Beta-Setup.exe");
    if (!fs.existsSync(setupExe)) return;

    const extractTarget = makeTempDir();
    execFileSync(setupExe, ["--extract-only", extractTarget], { stdio: "pipe" });

    assert.equal(fs.existsSync(path.join(extractTarget, "server.mjs")), true);
    assert.equal(fs.existsSync(path.join(extractTarget, "dist", "index.html")), true);
    assert.equal(fs.existsSync(path.join(extractTarget, "Garmin Running Lab.exe")), true);
    assert.equal(fs.existsSync(path.join(extractTarget, ".env")), false);
    assert.equal(fs.existsSync(path.join(extractTarget, ".garmin_tokens")), false);

    const idxRaw = JSON.parse(fs.readFileSync(path.join(extractTarget, "data", "activities", "_index.json"), "utf-8"));
    assert.deepEqual(idxRaw, []);

    const status = getPersonalAuthStatus({ baseDir: extractTarget, homeDir: extractTarget });
    assert.equal(status.configured, false);
    assert.equal(status.needsOnboarding, true);
  });

  test("Linux Beta distribution bundles (Cortex-Run-Beta-Linux.run & tar.gz) extract clean, zero-credential workspace with Linux shell launchers", async () => {
    const { execSync } = await import("node:child_process");
    const linuxRun = path.resolve(process.cwd(), "Cortex-Run-Beta-Linux.run");
    const linuxTar = path.resolve(process.cwd(), "Cortex-Run-v2.0-Linux.tar.gz");

    if (!fs.existsSync(linuxRun) || !fs.existsSync(linuxTar)) return;

    // Verify self-extracting .run payload
    const buf = fs.readFileSync(linuxRun);
    const marker = Buffer.from("__PAYLOAD_ARCHIVE_BEGINS_HERE__\n");
    const markerIdx = buf.indexOf(marker);
    assert.notEqual(markerIdx, -1, "Marker must exist in .run script");

    const payload = buf.subarray(markerIdx + marker.length);
    const extractTarget = makeTempDir();
    const tempTar = path.join(extractTarget, "embedded.tar.gz");
    fs.writeFileSync(tempTar, payload);

    execSync(`tar -xzf "${tempTar}" -C "${extractTarget}"`);

    assert.equal(fs.existsSync(path.join(extractTarget, "cortex-run.sh")), true);
    assert.equal(fs.existsSync(path.join(extractTarget, "stop.sh")), true);
    assert.equal(fs.existsSync(path.join(extractTarget, "sync.sh")), true);
    assert.equal(fs.existsSync(path.join(extractTarget, "server.mjs")), true);
    assert.equal(fs.existsSync(path.join(extractTarget, "dist", "index.html")), true);
    assert.equal(fs.existsSync(path.join(extractTarget, ".env")), false);
    assert.equal(fs.existsSync(path.join(extractTarget, ".garmin_tokens")), false);

    const idxRaw = JSON.parse(fs.readFileSync(path.join(extractTarget, "data", "activities", "_index.json"), "utf-8"));
    assert.deepEqual(idxRaw, []);

    const status = getPersonalAuthStatus({ baseDir: extractTarget, homeDir: extractTarget });
    assert.equal(status.configured, false);
    assert.equal(status.needsOnboarding, true);

    fs.rmSync(extractTarget, { recursive: true, force: true });
  });
});
