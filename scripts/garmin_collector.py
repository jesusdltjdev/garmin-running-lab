#!/usr/bin/env python3
"""
Garmin Running Lab v2.0 — Deep Local-First Collector
Extracts full Forerunner 265 telemetry, biomechanics, 1Hz streams, GPS routes,
lactate thresholds, 4-week load focus, overnight 5-min HRV & hypnograms,
stress, respiration, NEAT, body composition, personal records, and workouts
into the decoupled local JSON/CSV database (data/).
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
from datetime import date as Date, datetime, timedelta
from pathlib import Path
from typing import Any

from garminconnect import Garmin

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
ACTIVITIES_DIR = DATA_DIR / "activities"
STREAMS_DIR = DATA_DIR / "streams"
DAILY_DIR = DAILY_PATH = DATA_DIR / "daily"
ATHLETE_DIR = DATA_DIR / "athlete"
SYNC_STATE_PATH = DATA_DIR / "sync_state.json"

ZONE_NAMES = {
    1: "Z1 Recuperación",
    2: "Z2 Base Aeróbica",
    3: "Z3 Tempo",
    4: "Z4 Umbral",
    5: "Z5 Anaeróbico",
}

POWER_ZONE_NAMES = {
    1: "PZ1 Recuperación Activa",
    2: "PZ2 Resistencia Aeróbica",
    3: "PZ3 Tempo / Maratón",
    4: "PZ4 Umbral rFTP",
    5: "PZ5 Supra-Umbral / VO2max",
}

PR_TYPE_MAP: dict[int, tuple[str, str, str]] = {
    1: ("fastest_1k", "1 Kilómetro", "seconds"),
    2: ("fastest_1mi", "1 Milla (1.61 km)", "seconds"),
    3: ("fastest_5k", "5K", "seconds"),
    4: ("fastest_10k", "10K", "seconds"),
    5: ("fastest_half_marathon", "Media Maratón", "seconds"),
    6: ("fastest_marathon", "Maratón", "seconds"),
    7: ("longest_run", "Tirada Más Larga", "meters"),
    8: ("longest_ride", "Ruta Ciclismo Más Larga", "meters"),
    9: ("longest_swim", "Nado Más Largo", "meters"),
    10: ("most_ascent", "Mayor Desnivel Positivo", "meters"),
    12: ("most_steps_in_a_day", "Récord Pasos en 1 Día", "count"),
    13: ("most_steps_in_a_week", "Récord Pasos en 1 Semana", "count"),
    14: ("most_steps_in_a_month", "Récord Pasos en 1 Mes", "count"),
    15: ("longest_goal_streak", "Mayor Racha de Objetivos", "days"),
    16: ("longest_active_streak", "Mayor Racha Activa", "days"),
}


def emit_progress(step: str, message: str, pct: int | None = None) -> None:
    payload = {"step": step, "message": message, "pct": pct, "ts": datetime.now().isoformat()}
    print(f"[PROGRESS] {json.dumps(payload, ensure_ascii=False)}", flush=True)


def opt_float(val: Any, ndigits: int | None = None) -> float | None:
    if val is None or val == "":
        return None
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return round(f, ndigits) if ndigits is not None else f
    except (TypeError, ValueError):
        return None


def opt_int(val: Any) -> int | None:
    if val is None or val == "":
        return None
    try:
        return int(round(float(val)))
    except (TypeError, ValueError):
        return None


def format_pace(distance_m: float | None, duration_s: float | None) -> str | None:
    if not distance_m or distance_m <= 0 or not duration_s or duration_s <= 0:
        return None
    sec_per_km = duration_s / (distance_m / 1000.0)
    mins = int(sec_per_km // 60)
    secs = int(round(sec_per_km % 60))
    if secs == 60:
        mins += 1
        secs = 0
    return f"{mins}:{secs:02d} /km"


def format_speed_pace(speed_mps: float | None) -> str | None:
    if not speed_mps or speed_mps <= 0:
        return None
    return format_pace(1000.0, 1000.0 / speed_mps)


def format_swim_pace(distance_m: float | None, duration_s: float | None) -> str | None:
    if not distance_m or distance_m <= 0 or not duration_s or duration_s <= 0:
        return None
    sec_per_100m = duration_s / (distance_m / 100.0)
    mins = int(sec_per_100m // 60)
    secs = int(round(sec_per_100m % 60))
    if secs == 60:
        mins += 1
        secs = 0
    return f"{mins}:{secs:02d} /100m"


def format_duration_hms(seconds: float | None) -> str | None:
    if seconds is None or seconds < 0:
        return None
    total = int(round(seconds))
    h = total // 3600
    m = (total % 3600) // 60
    s = total % 60
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


def f_to_c(temp_f: float | None) -> float | None:
    if temp_f is None:
        return None
    return round((temp_f - 32.0) * 5.0 / 9.0, 1)


def mph_to_kmh(mph: float | None) -> float | None:
    if mph is None:
        return None
    return round(mph * 1.60934, 1)


def mirror_tokens(client: Any, source_dir: str | None = None) -> None:
    """Mirrors active tokens across project shared directory and user profile directories."""
    user_home = Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or "")
    targets = [
        ROOT_DIR / ".garmin_tokens",
        user_home / ".garmin_mcp_tokens",
        user_home / ".garminconnect",
    ]
    for target in targets:
        try:
            if source_dir and target.exists() and Path(source_dir).resolve() == target.resolve():
                continue
            target.mkdir(parents=True, exist_ok=True)
            if hasattr(client, "client") and hasattr(client.client, "dump"):
                client.client.dump(str(target))
        except Exception as e:
            sys.stderr.write(f"[WARN] No se pudo replicar token a {target}: {e}\n")


class PoliteGarmin:
    def __init__(self, token_dir: str | list[str] | None = None, delay_s: float = 0.28) -> None:
        self.delay_s = delay_s
        self._last = 0.0

        if isinstance(token_dir, str):
            candidate_dirs = [token_dir]
            # Add other candidates as fallback
            for d in resolve_token_candidates():
                if d not in candidate_dirs:
                    candidate_dirs.append(d)
        elif isinstance(token_dir, list):
            candidate_dirs = token_dir
        else:
            candidate_dirs = resolve_token_candidates()

        self.client = Garmin()
        authenticated = False
        last_error = None
        working_dir = None

        for c_dir in candidate_dirs:
            if not c_dir or not Path(c_dir).exists():
                continue
            try:
                self.client.login(str(c_dir))
                name = self.client.get_full_name()
                authenticated = True
                working_dir = str(c_dir)
                sys.stderr.write(f"[OK] Sesión Garmin Connect validada con atleta: {name} (tokens: {working_dir})\n")
                break
            except Exception as exc:
                sys.stderr.write(f"[WARN] Tokens en {c_dir} fallaron ({str(exc)[:90]}). Probando siguiente...\n")
                last_error = exc

        if not authenticated:
            raise RuntimeError(
                f"No se pudo iniciar sesión con ninguna de las rutas de tokens ({candidate_dirs}). Último error: {last_error}"
            )

        # Mirror working tokens to all standard locations so both PCs and all tools have fresh tokens
        mirror_tokens(self.client, working_dir)

    def call(self, method_name: str, *args: Any, **kwargs: Any) -> Any:
        elapsed = time.monotonic() - self._last
        if elapsed < self.delay_s:
            time.sleep(self.delay_s - elapsed)
        self._last = time.monotonic()
        fn = getattr(self.client, method_name, None)
        if fn is None:
            return None
        try:
            return fn(*args, **kwargs)
        except Exception as exc:
            sys.stderr.write(f"[WARN] {method_name}{args} failed: {str(exc)[:140]}\n")
            return None


def sync_athlete_profile(api: PoliteGarmin, today_str: str) -> dict[str, Any]:
    emit_progress("athlete", "Sincronizando perfil fisiológico, umbrales LTHR/rFTP y récords...", 8)
    ATHLETE_DIR.mkdir(parents=True, exist_ok=True)

    user_prof = api.call("get_user_profile") or {}
    user_data = user_prof.get("userData") or {}
    lt_raw = api.call("get_lactate_threshold") or {}
    hr_zones_raw = api.call("get_heart_rate_zones_v2") or []
    train_status: dict[str, Any] = {}
    active_status_date = today_str
    for back_days in range(0, 4):
        probe_d = (Date.fromisoformat(today_str) - timedelta(days=back_days)).isoformat()
        cand = api.call("get_training_status", probe_d) or {}
        bal_probe = (cand.get("mostRecentTrainingLoadBalance") or {}).get("metricsTrainingLoadBalanceDTOMap")
        dev_probe = (cand.get("mostRecentTrainingLoadBalance") or {}).get("recordedDevices") or (cand.get("mostRecentTrainingStatus") or {}).get("recordedDevices")
        if not train_status:
            train_status = cand
        if bal_probe or dev_probe:
            train_status = cand
            active_status_date = probe_d
            break

    body_comp_raw = api.call("get_body_composition", (Date.fromisoformat(today_str) - timedelta(days=89)).isoformat(), today_str) or {}
    race_preds_raw = api.call("get_race_predictions") or {}
    endurance_raw = api.call("get_endurance_score", active_status_date) or {}
    hill_raw = api.call("get_hill_score", active_status_date) or {}
    prs_raw = api.call("get_personal_record") or []
    workouts_raw = api.call("get_workouts", 0, 50) or []

    user_pk = user_prof.get("id") or lt_raw.get("speed_and_heart_rate", {}).get("userProfilePK")
    gear_raw = api.call("get_gear", user_pk) if user_pk else []

    height_cm = opt_float(user_data.get("height"), 1) or 172.0
    weight_g = opt_float(user_data.get("weight"))
    profile_weight_kg = round(weight_g / 1000.0, 2) if weight_g and weight_g > 1000 else (weight_g or 70.9)

    # Check latest body composition weight (sorted by date descending)
    bc_list = body_comp_raw.get("dateWeightList") or []
    bc_days = []
    latest_bc_weight = None
    if isinstance(bc_list, list):
        bc_sorted = sorted(
            [x for x in bc_list if isinstance(x, dict)],
            key=lambda x: str(x.get("calendarDate") or ""),
            reverse=True,
        )
        for item in bc_sorted:
            wg = opt_float(item.get("weight"))
            wkg = round(wg / 1000.0, 2) if wg and wg > 500 else wg
            if wkg and latest_bc_weight is None:
                latest_bc_weight = wkg
            bc_days.append({
                "date": item.get("calendarDate"),
                "weight_kg": wkg,
                "body_fat_pct": opt_float(item.get("bodyFat"), 1),
                "body_water_pct": opt_float(item.get("bodyWater"), 1),
                "muscle_mass_kg": round(opt_float(item.get("muscleMass")) / 1000.0, 2) if opt_float(item.get("muscleMass")) else None,
                "bmi": opt_float(item.get("bmi"), 1),
            })

    lt_shr = lt_raw.get("speed_and_heart_rate") or {}
    lt_pow = lt_raw.get("power") or {}
    raw_lt_speed = opt_float(lt_shr.get("speed") or user_data.get("lactateThresholdSpeed"))
    # Garmin stores LT speed in decameters/s (e.g. 0.35833 -> 3.5833 m/s) when < 1.5
    ltp_mps = round(raw_lt_speed * 10.0, 4) if raw_lt_speed and raw_lt_speed < 1.5 else raw_lt_speed
    lthr_bpm = opt_int(lt_shr.get("heartRate") or user_data.get("lactateThresholdHeartRate")) or 178
    rftp_w = opt_int(lt_pow.get("functionalThresholdPower")) or 352
    weight_kg = latest_bc_weight or opt_float(lt_pow.get("weight"), 1) or profile_weight_kg

    # Running HR Zones config
    run_hr_cfg = None
    if isinstance(hr_zones_raw, list):
        for zc in hr_zones_raw:
            if isinstance(zc, dict) and zc.get("sport") == "RUNNING":
                run_hr_cfg = zc
                break
        if not run_hr_cfg and hr_zones_raw:
            run_hr_cfg = hr_zones_raw[0]

    max_hr = opt_int(run_hr_cfg.get("maxHeartRateUsed")) if isinstance(run_hr_cfg, dict) else 199
    rest_hr = opt_int(run_hr_cfg.get("restingHeartRateUsed")) if isinstance(run_hr_cfg, dict) else 45

    # Extract 4-week Load Focus & Primary Device
    load_bal_root = train_status.get("mostRecentTrainingLoadBalance") or {}
    bal_map = load_bal_root.get("metricsTrainingLoadBalanceDTOMap") or {}
    load_focus = None
    for _, bal in bal_map.items():
        if isinstance(bal, dict):
            load_focus = {
                "calendar_date": bal.get("calendarDate"),
                "aerobic_low": opt_float(bal.get("monthlyLoadAerobicLow"), 1),
                "aerobic_low_target_min": opt_float(bal.get("monthlyLoadAerobicLowTargetMin"), 0),
                "aerobic_low_target_max": opt_float(bal.get("monthlyLoadAerobicLowTargetMax"), 0),
                "aerobic_high": opt_float(bal.get("monthlyLoadAerobicHigh"), 1),
                "aerobic_high_target_min": opt_float(bal.get("monthlyLoadAerobicHighTargetMin"), 0),
                "aerobic_high_target_max": opt_float(bal.get("monthlyLoadAerobicHighTargetMax"), 0),
                "anaerobic": opt_float(bal.get("monthlyLoadAnaerobic"), 1),
                "anaerobic_target_min": opt_float(bal.get("monthlyLoadAnaerobicTargetMin"), 0),
                "anaerobic_target_max": opt_float(bal.get("monthlyLoadAnaerobicTargetMax"), 0),
                "feedback_phrase": bal.get("trainingBalanceFeedbackPhrase"),
            }
            if bal.get("primaryTrainingDevice"):
                break

    devices = load_bal_root.get("recordedDevices") or (train_status.get("mostRecentTrainingStatus") or {}).get("recordedDevices") or []
    primary_device = devices[0] if devices else {"deviceName": "Garmin Watch", "imageURL": None}

    # Parse race predictions
    preds = {}
    if isinstance(race_preds_raw, dict):
        preds = {
            "5k": opt_int(race_preds_raw.get("time5K")),
            "10k": opt_int(race_preds_raw.get("time10K")),
            "half_marathon": opt_int(race_preds_raw.get("timeHalfMarathon")),
            "marathon": opt_int(race_preds_raw.get("timeMarathon")),
            "calendar_date": race_preds_raw.get("calendarDate"),
        }
    elif isinstance(race_preds_raw, list) and race_preds_raw:
        latest_rp = race_preds_raw[-1]
        if isinstance(latest_rp, dict):
            preds = {
                "5k": opt_int(latest_rp.get("time5K")),
                "10k": opt_int(latest_rp.get("time10K")),
                "half_marathon": opt_int(latest_rp.get("timeHalfMarathon")),
                "marathon": opt_int(latest_rp.get("timeMarathon")),
                "calendar_date": latest_rp.get("calendarDate"),
            }

    vo2_node = ((train_status.get("mostRecentVO2Max") or {}).get("generic")) or {}
    vo2_precise = opt_float(vo2_node.get("vo2MaxPreciseValue"), 1) or opt_float(user_data.get("vo2MaxRunning"), 1)

    profile_doc = {
        "updated_at": datetime.now().isoformat(),
        "user_id": user_pk,
        "gender": user_data.get("gender", "MALE"),
        "birth_date": user_data.get("birthDate"),
        "height_cm": height_cm,
        "leg_length_m": round(0.53 * (height_cm / 100.0), 4),
        "weight_kg": weight_kg,
        "vo2_max_running": vo2_precise,
        "thresholds": {
            "lthr_bpm": lthr_bpm,
            "ltp_speed_mps": ltp_mps,
            "ltp_pace_min_km": format_speed_pace(ltp_mps),
            "rftp_watts": rftp_w,
            "rftp_w_per_kg": round(rftp_w / weight_kg, 2) if weight_kg else None,
            "max_hr_bpm": max_hr or 199,
            "resting_hr_bpm": rest_hr or 45,
            "lt_detected_at": lt_shr.get("calendarDate") or lt_pow.get("calendarDate"),
        },
        "hr_zones_config": {
            "method": run_hr_cfg.get("trainingMethod") if isinstance(run_hr_cfg, dict) else "LACTATE_THRESHOLD",
            "z1_floor": run_hr_cfg.get("zone1Floor", 117) if isinstance(run_hr_cfg, dict) else 117,
            "z2_floor": run_hr_cfg.get("zone2Floor", 145) if isinstance(run_hr_cfg, dict) else 145,
            "z3_floor": run_hr_cfg.get("zone3Floor", 161) if isinstance(run_hr_cfg, dict) else 161,
            "z4_floor": run_hr_cfg.get("zone4Floor", 169) if isinstance(run_hr_cfg, dict) else 169,
            "z5_floor": run_hr_cfg.get("zone5Floor", 181) if isinstance(run_hr_cfg, dict) else 181,
            "max_hr": max_hr or 199,
        },
        "schedule_preferences": {
            "available_days": user_data.get("availableTrainingDays") or [],
            "preferred_long_days": user_data.get("preferredLongTrainingDays") or [],
            "sleep_start_sec": (user_prof.get("userSleep") or {}).get("sleepTime"),
            "wake_time_sec": (user_prof.get("userSleep") or {}).get("wakeTime"),
        },
        "primary_device": {
            "device_id": primary_device.get("deviceId"),
            "name": primary_device.get("deviceName", "Garmin Forerunner 265"),
            "image_url": primary_device.get("imageURL"),
        },
        "load_focus_4w": load_focus,
        "race_predictions": preds,
        "endurance_score": opt_int(endurance_raw.get("overallScore")) if isinstance(endurance_raw, dict) else None,
        "hill_score": {
            "overall": opt_int(hill_raw.get("overallScore")),
            "strength": opt_int(hill_raw.get("strengthScore")),
            "endurance": opt_int(hill_raw.get("enduranceScore")),
        } if isinstance(hill_raw, dict) and hill_raw.get("overallScore") is not None else None,
        "body_composition_history": bc_days,
        "gear": gear_raw if isinstance(gear_raw, list) else [],
    }
    (ATHLETE_DIR / "profile.json").write_text(json.dumps(profile_doc, indent=2, ensure_ascii=False), encoding="utf-8")

    # Save Personal Records
    parsed_prs = []
    if isinstance(prs_raw, list):
        for pr in prs_raw:
            if not isinstance(pr, dict):
                continue
            tid = opt_int(pr.get("typeId"))
            val = opt_float(pr.get("value"))
            code, label_es, unit = PR_TYPE_MAP.get(tid or -1, (f"type_{tid}", f"Récord #{tid}", "raw"))
            formatted = str(val)
            if unit == "seconds" and val is not None:
                formatted = format_duration_hms(val) or ""
            elif unit == "meters" and val is not None:
                formatted = f"{val / 1000.0:.2f} km" if val >= 1000 else f"{val:.0f} m"
            elif unit == "count" and val is not None:
                formatted = f"{int(round(val)):,}".replace(",", ".")
            elif unit == "days" and val is not None:
                formatted = f"{int(round(val))} días"

            parsed_prs.append({
                "type_id": tid,
                "record_type": code,
                "label": label_es,
                "unit": unit,
                "raw_value": val,
                "value_seconds": val if unit == "seconds" else None,
                "value_meters": val if unit == "meters" else None,
                "formatted": formatted,
                "activity_id": str(pr.get("activityId")) if pr.get("activityId") else None,
                "activity_name": pr.get("activityName"),
                "activity_type": pr.get("activityType"),
                "record_date": (pr.get("activityStartDateTimeLocalFormatted") or pr.get("actStartDateTimeInGMTFormatted") or "")[:10],
            })
    (ATHLETE_DIR / "records.json").write_text(json.dumps(parsed_prs, indent=2, ensure_ascii=False), encoding="utf-8")

    # Save Workouts library snapshot
    parsed_workouts = []
    if isinstance(workouts_raw, list):
        for w in workouts_raw:
            if not isinstance(w, dict):
                continue
            sport_dto = w.get("sportType") or {}
            parsed_workouts.append({
                "workout_id": str(w.get("workoutId")),
                "name": w.get("workoutName"),
                "description": w.get("description"),
                "sport": sport_dto.get("sportTypeKey") if isinstance(sport_dto, dict) else "running",
                "estimated_duration_sec": opt_int(w.get("estimatedDurationInSecs")),
                "estimated_distance_m": opt_float(w.get("estimatedDistanceInMeters"), 0),
                "updated_at": w.get("updateDate") or w.get("createdDate"),
            })
    (ATHLETE_DIR / "workouts.json").write_text(json.dumps(parsed_workouts, indent=2, ensure_ascii=False), encoding="utf-8")
    return profile_doc


def extract_1hz_stream(details_raw: dict[str, Any], activity_id: str) -> dict[str, Any] | None:
    descriptors = details_raw.get("metricDescriptors") or []
    metrics_rows = details_raw.get("activityDetailMetrics") or []
    if not descriptors or not metrics_rows:
        return None

    idx_by_key = {d.get("key"): d.get("metricsIndex") for d in descriptors if isinstance(d, dict)}

    def get_val(arr: list[Any], key: str) -> float | None:
        idx = idx_by_key.get(key)
        if idx is None or idx >= len(arr):
            return None
        return opt_float(arr[idx])

    channels: dict[str, list[Any]] = {
        "elapsed_s": [],
        "distance_m": [],
        "lat": [],
        "lon": [],
        "elevation_m": [],
        "hr_bpm": [],
        "speed_mps": [],
        "gap_speed_mps": [],
        "power_w": [],
        "work_kj": [],
        "cadence_spm": [],
        "gct_ms": [],
        "vert_osc_cm": [],
        "vert_ratio_pct": [],
        "stride_cm": [],
        "perf_cond": [],
        "body_battery": [],
        "temp_c": [],
    }

    for row in metrics_rows:
        arr = row.get("metrics") if isinstance(row, dict) else None
        if not isinstance(arr, list):
            continue
        elapsed = get_val(arr, "sumElapsedDuration")
        if elapsed is None:
            elapsed = get_val(arr, "sumDuration")
        dist = get_val(arr, "sumDistance")
        lat = get_val(arr, "directLatitude")
        lon = get_val(arr, "directLongitude")
        ele = get_val(arr, "directElevation")
        hr = get_val(arr, "directHeartRate")
        spd = get_val(arr, "directSpeed")
        gap = get_val(arr, "directGradeAdjustedSpeed")
        pwr = get_val(arr, "directPower")
        acc_pwr = get_val(arr, "sumAccumulatedPower")
        dbl_cad = get_val(arr, "directDoubleCadence")
        frac_cad = get_val(arr, "directFractionalCadence") or 0.0
        run_cad = get_val(arr, "directRunCadence")
        cad = round(dbl_cad + frac_cad * 2.0, 1) if dbl_cad is not None else (round(run_cad * 2.0, 1) if run_cad is not None else None)
        gct = get_val(arr, "directGroundContactTime")
        vo = get_val(arr, "directVerticalOscillation")
        vr = get_val(arr, "directVerticalRatio")
        stride = get_val(arr, "directStrideLength")
        pc = get_val(arr, "directPerformanceCondition")
        bb = get_val(arr, "directBodyBattery")
        tmp = get_val(arr, "directAirTemperature")

        channels["elapsed_s"].append(round(elapsed, 1) if elapsed is not None else None)
        channels["distance_m"].append(round(dist, 1) if dist is not None else None)
        channels["lat"].append(round(lat, 6) if lat is not None else None)
        channels["lon"].append(round(lon, 6) if lon is not None else None)
        channels["elevation_m"].append(round(ele, 1) if ele is not None else None)
        channels["hr_bpm"].append(int(round(hr)) if hr is not None else None)
        channels["speed_mps"].append(round(spd, 3) if spd is not None else None)
        channels["gap_speed_mps"].append(round(gap, 3) if gap is not None else None)
        channels["power_w"].append(int(round(pwr)) if pwr is not None else None)
        channels["work_kj"].append(round(acc_pwr / 1000.0, 2) if acc_pwr is not None else None)
        channels["cadence_spm"].append(cad)
        channels["gct_ms"].append(round(gct, 1) if gct is not None else None)
        channels["vert_osc_cm"].append(round(vo, 2) if vo is not None else None)
        channels["vert_ratio_pct"].append(round(vr, 2) if vr is not None else None)
        channels["stride_cm"].append(round(stride, 1) if stride is not None else None)
        channels["perf_cond"].append(int(round(pc)) if pc is not None else None)
        channels["body_battery"].append(int(round(bb)) if bb is not None else None)
        channels["temp_c"].append(round(tmp, 1) if tmp is not None else None)

    return {
        "activity_id": activity_id,
        "sample_count": len(channels["elapsed_s"]),
        "channels": channels,
    }


def is_myfitnesspal_activity(doc_or_item: dict[str, Any]) -> bool:
    if not isinstance(doc_or_item, dict):
        return False
    name = str(doc_or_item.get("activityName") or doc_or_item.get("name") or "").lower()
    desc = str(doc_or_item.get("description") or "").lower()
    return "myfitnesspal" in name or "myfitnesspal" in desc


def sync_activities(
    api: PoliteGarmin,
    limit: int = 500,
    enrich_limit: int = 500,
    stream_limit: int = 500,
    force: bool = False,
) -> dict[str, Any]:
    ACTIVITIES_DIR.mkdir(parents=True, exist_ok=True)
    STREAMS_DIR.mkdir(parents=True, exist_ok=True)
    index_path = ACTIVITIES_DIR / "_index.json"

    # Purgar cualquier actividad previa de MyFitnessPal en disco
    for fpath in list(ACTIVITIES_DIR.glob("*.json")):
        if fpath.name == "_index.json":
            continue
        try:
            d = json.loads(fpath.read_text(encoding="utf-8"))
            if is_myfitnesspal_activity(d):
                fpath.unlink(missing_ok=True)
                (STREAMS_DIR / fpath.name).unlink(missing_ok=True)
        except Exception:
            pass

    existing_index: list[dict[str, Any]] = []
    if index_path.exists():
        try:
            existing_index = [
                item for item in json.loads(index_path.read_text(encoding="utf-8"))
                if not is_myfitnesspal_activity(item)
            ]
        except Exception:
            existing_index = []

    existing_id_set = {str(item.get("activity_id")) for item in existing_index if item.get("activity_id")}

    # Detección inteligente de huecos: consultar en lotes hasta encontrar actividades ya indexadas
    raw_list: list[dict[str, Any]] = []
    batch_size = 50
    start_idx = 0
    max_to_fetch = max(limit, 30)

    while start_idx < max_to_fetch:
        cur_batch = min(batch_size, max_to_fetch - start_idx)
        emit_progress("activities_list", f"Consultando actividades {start_idx + 1} a {start_idx + cur_batch} en Garmin Connect...", 18)
        batch = api.call("get_activities", start_idx, cur_batch) or []
        if not batch or not isinstance(batch, list):
            break
        raw_list.extend([b for b in batch if isinstance(b, dict) and not is_myfitnesspal_activity(b)])
        start_idx += len(batch)

        # Si ya alcanzamos actividades que existían previamente y no es barrido histórico completo, parar
        found_existing = any(str(item.get("activityId")) in existing_id_set for item in batch if isinstance(item, dict))
        if found_existing and limit <= 100 and start_idx >= limit:
            break
        if len(batch) < cur_batch:
            break

    # Merge raw_list IDs with existing_index IDs (preserving older ones if any)
    raw_by_id: dict[str, dict[str, Any]] = {}
    for item in raw_list:
        if isinstance(item, dict) and item.get("activityId") is not None:
            raw_by_id[str(item["activityId"])] = item

    ordered_ids: list[str] = list(raw_by_id.keys())
    for item in existing_index:
        aid = str(item.get("activity_id"))
        if aid not in raw_by_id:
            ordered_ids.append(aid)

    updated_count = 0
    streamed_count = 0

    for rank, aid in enumerate(ordered_ids):
        act_path = ACTIVITIES_DIR / f"{aid}.json"
        stream_path = STREAMS_DIR / f"{aid}.json"

        existing_doc: dict[str, Any] = {}
        if act_path.exists():
            try:
                existing_doc = json.loads(act_path.read_text(encoding="utf-8"))
            except Exception:
                existing_doc = {}

        is_v2 = existing_doc.get("schema_version") == 2
        is_existing_swim = "swim" in str(existing_doc.get("activity_type") or "").lower()
        swim_incomplete = is_existing_swim and (
            not existing_doc.get("swimming_metrics")
            or existing_doc["swimming_metrics"].get("total_strokes") is None
            or (
                "lap" in str(existing_doc.get("activity_type") or "").lower()
                and not existing_doc["swimming_metrics"].get("length_splits")
            )
        )
        is_new_activity = aid not in existing_id_set
        want_v2_enrich = is_new_activity or (rank < enrich_limit)
        want_stream = is_new_activity or (rank < stream_limit)

        need_activity_fetch = force or (not act_path.exists()) or (want_v2_enrich and (not is_v2 or swim_incomplete))
        need_stream_fetch = want_stream and (force or not stream_path.exists())

        if not need_activity_fetch and not need_stream_fetch:
            continue

        pct = min(68, 20 + int((rank / max(1, len(ordered_ids))) * 48))
        emit_progress("activity_detail", f"Enriqueciendo carrera {aid} ({rank + 1}/{len(ordered_ids)})...", pct)

        if need_activity_fetch:
            act_full = api.call("get_activity", aid)
            if isinstance(act_full, dict):
                summary = act_full.get("summaryDTO") or {}
                act_type_dto = act_full.get("activityTypeDTO") or {}
                act_type = act_type_dto.get("typeKey") or existing_doc.get("activity_type") or "running"
                is_swim = "swim" in str(act_type)

                splits_raw = api.call("get_activity_splits", aid) or {}
                hr_zones_raw = api.call("get_activity_hr_in_timezones", aid) or []
                pwr_zones_raw = api.call("get_activity_power_in_timezones", aid) or []
                typed_splits_raw = api.call("get_activity_typed_splits", aid) or {}
                weather_raw = api.call("get_activity_weather", aid) or {}

                strength_sets = None
                if "strength" in str(act_type):
                    strength_sets = api.call("get_activity_exercise_sets", aid)

                # Parse 1km splits (preserving v1 schema + adding power/cadence/gct/gap & swim lengths when available)
                lap_dtos = splits_raw.get("lapDTOs") if isinstance(splits_raw, dict) else None
                parsed_splits = []
                parsed_length_splits = []
                global_len_idx = 0
                if isinstance(lap_dtos, list) and lap_dtos:
                    for idx_s, sp in enumerate(lap_dtos, start=1):
                        if not isinstance(sp, dict):
                            continue
                        dist_m = opt_float(sp.get("distance"), 2)
                        dur_s = opt_float(sp.get("duration"), 3)
                        spd = opt_float(sp.get("averageSpeed"), 4)
                        gap_spd = opt_float(sp.get("avgGradeAdjustedSpeed"), 4)
                        dbl_c = opt_float(sp.get("averageRunCadence"), 1) or opt_float(sp.get("averageSwimCadence"), 1)
                        sp_strokes = opt_int(sp.get("totalNumberOfStrokes") or sp.get("totalStrokes"))
                        sp_swolf = opt_int(sp.get("averageSWOLF"))
                        sp_dps = opt_float(sp.get("averageStrokeDistance"), 2)
                        if (not sp_dps or sp_dps <= 0) and dist_m and sp_strokes and sp_strokes > 0:
                            sp_dps = round(dist_m / sp_strokes, 2)
                        lap_num = opt_int(sp.get("lapIndex")) or idx_s
                        parsed_splits.append({
                            "split_index": lap_num,
                            "distance_meters": dist_m,
                            "duration_seconds": dur_s,
                            "avg_heart_rate": opt_float(sp.get("averageHR"), 1),
                            "max_heart_rate": opt_float(sp.get("maxHR"), 1),
                            "avg_speed_mps": spd,
                            "avg_gap_speed_mps": gap_spd,
                            "pace_min_km": format_pace(dist_m, dur_s) if not is_swim else None,
                            "gap_pace_min_km": format_speed_pace(gap_spd) if (not is_swim and gap_spd) else None,
                            "elevation_gain_meters": opt_float(sp.get("elevationGain"), 1) or 0.0,
                            "elevation_loss_meters": opt_float(sp.get("elevationLoss"), 1) or 0.0,
                            "avg_power": opt_float(sp.get("averagePower"), 1),
                            "normalised_power": opt_float(sp.get("normalizedPower"), 1),
                            "avg_cadence_spm": dbl_c,
                            "avg_gct_ms": opt_float(sp.get("groundContactTime"), 1),
                            "avg_stride_cm": opt_float(sp.get("strideLength"), 1),
                            "avg_vert_osc_cm": opt_float(sp.get("verticalOscillation"), 2),
                            "stroke_count": sp_strokes,
                            "swolf": sp_swolf,
                            "dps_m": sp_dps,
                            "stroke_type": sp.get("swimStroke"),
                        })

                        len_dtos = sp.get("lengthDTOs")
                        if isinstance(len_dtos, list) and len_dtos:
                            for ldto in len_dtos:
                                if not isinstance(ldto, dict):
                                    continue
                                l_dist = opt_float(ldto.get("distance"), 2)
                                l_dur = opt_float(ldto.get("duration"), 3)
                                l_strokes = opt_int(ldto.get("totalNumberOfStrokes") or ldto.get("totalStrokes"))
                                # Skip rest intervals or instantaneous drill-log button presses (< 5s or 0m)
                                if not l_dist or l_dist <= 0 or not l_dur or l_dur < 5.0:
                                    continue
                                global_len_idx += 1
                                l_swolf = opt_int(ldto.get("averageSWOLF"))
                                if l_swolf is not None and l_swolf <= 0:
                                    l_swolf = None
                                if l_swolf is None and l_dur and l_strokes and l_strokes > 0:
                                    l_swolf = int(round(l_dur + l_strokes))
                                l_pace_sec = round(l_dur / (l_dist / 100.0), 1) if (l_dur and l_dist and l_dist > 0) else None
                                l_cad = opt_float(ldto.get("averageSwimCadence"), 1)
                                if l_cad is None and l_strokes and l_dur and l_dur > 0:
                                    l_cad = round((l_strokes / l_dur) * 60.0, 1)
                                parsed_length_splits.append({
                                    "length_index": global_len_idx,
                                    "lap_index": lap_num,
                                    "distance_meters": l_dist,
                                    "duration_seconds": l_dur,
                                    "stroke_count": l_strokes,
                                    "swolf": l_swolf,
                                    "stroke_type": ldto.get("swimStroke") or "FREESTYLE",
                                    "avg_speed_mps": opt_float(ldto.get("averageSpeed"), 3),
                                    "avg_heart_rate": opt_float(ldto.get("averageHR"), 1),
                                    "max_heart_rate": opt_float(ldto.get("maxHR"), 1),
                                    "pace_100m_sec": l_pace_sec,
                                    "pace_100m_formatted": format_swim_pace(l_dist, l_dur),
                                    "avg_cadence_spm": l_cad,
                                })
                else:
                    parsed_splits = existing_doc.get("splits") or []
                    parsed_length_splits = (existing_doc.get("swimming_metrics") or {}).get("length_splits") or []

                # Parse HR Zones
                parsed_hr_zones = []
                if isinstance(hr_zones_raw, list) and hr_zones_raw:
                    for z in hr_zones_raw:
                        if not isinstance(z, dict):
                            continue
                        zn = opt_int(z.get("zoneNumber")) or 1
                        parsed_hr_zones.append({
                            "zone_number": zn,
                            "zone_name": ZONE_NAMES.get(zn, f"Z{zn}"),
                            "seconds_in_zone": opt_float(z.get("secsInZone"), 2) or 0.0,
                            "zone_low_boundary": opt_int(z.get("zoneLowBoundary")),
                        })
                    parsed_hr_zones.sort(key=lambda x: x["zone_number"])
                else:
                    parsed_hr_zones = existing_doc.get("hr_zones") or []

                # Parse Power Zones
                parsed_power_zones = []
                if isinstance(pwr_zones_raw, list) and pwr_zones_raw:
                    for pz in pwr_zones_raw:
                        if not isinstance(pz, dict):
                            continue
                        zn = opt_int(pz.get("zoneNumber")) or 1
                        parsed_power_zones.append({
                            "zone_number": zn,
                            "zone_name": POWER_ZONE_NAMES.get(zn, f"PZ{zn}"),
                            "seconds_in_zone": opt_float(pz.get("secsInZone"), 2) or 0.0,
                            "zone_low_boundary": opt_int(pz.get("zoneLowBoundary")),
                        })
                    parsed_power_zones.sort(key=lambda x: x["zone_number"])

                # Parse Typed Splits (Intervals: RWD_RUN, RWD_WALK, etc.)
                parsed_typed_splits = []
                raw_ts_list = typed_splits_raw.get("splits") if isinstance(typed_splits_raw, dict) else None
                if isinstance(raw_ts_list, list):
                    for ts_idx, ts in enumerate(raw_ts_list, start=1):
                        if not isinstance(ts, dict):
                            continue
                        tdist = opt_float(ts.get("distance"), 2)
                        tdur = opt_float(ts.get("duration"), 2)
                        parsed_typed_splits.append({
                            "index": ts_idx,
                            "type": ts.get("type", "ACTIVE"),
                            "distance_meters": tdist,
                            "duration_seconds": tdur,
                            "pace_min_km": format_pace(tdist, tdur) if not is_swim else None,
                            "avg_speed_mps": opt_float(ts.get("averageSpeed"), 3),
                            "avg_gap_speed_mps": opt_float(ts.get("avgGradeAdjustedSpeed"), 3),
                            "avg_heart_rate": opt_float(ts.get("averageHR"), 1),
                            "max_heart_rate": opt_float(ts.get("maxHR"), 1),
                            "avg_power": opt_float(ts.get("averagePower"), 1),
                            "normalised_power": opt_float(ts.get("normalizedPower"), 1),
                            "avg_cadence_spm": opt_float(ts.get("averageRunCadence"), 1),
                            "avg_gct_ms": opt_float(ts.get("groundContactTime"), 1),
                            "avg_stride_cm": opt_float(ts.get("strideLength"), 1),
                            "avg_vert_osc_cm": opt_float(ts.get("verticalOscillation"), 2),
                            "elevation_gain_m": opt_float(ts.get("elevationGain"), 1) or 0.0,
                        })

                # Parse Weather (Garmin /weather returns °F and mph)
                weather_doc = None
                if isinstance(weather_raw, dict) and weather_raw.get("temp") is not None:
                    tf = opt_float(weather_raw.get("temp"))
                    af = opt_float(weather_raw.get("apparentTemp"))
                    df = opt_float(weather_raw.get("dewPoint"))
                    w_mph = opt_float(weather_raw.get("windSpeed"))
                    g_mph = opt_float(weather_raw.get("windGust"))
                    station = weather_raw.get("weatherStationDTO") or {}
                    wtype = weather_raw.get("weatherTypeDTO") or {}
                    weather_doc = {
                        "temp_c": f_to_c(tf),
                        "apparent_temp_c": f_to_c(af),
                        "dew_point_c": f_to_c(df),
                        "temp_f": tf,
                        "dew_point_f": df,
                        "humidity_pct": opt_float(weather_raw.get("relativeHumidity"), 0),
                        "wind_speed_kmh": mph_to_kmh(w_mph),
                        "wind_gust_kmh": mph_to_kmh(g_mph),
                        "wind_dir": weather_raw.get("windDirectionCompassPoint"),
                        "condition": wtype.get("desc") if isinstance(wtype, dict) else None,
                        "station_name": station.get("name") if isinstance(station, dict) else None,
                    }

                dist_meters = opt_float(summary.get("distance"), 2) or existing_doc.get("distance_meters")
                dur_seconds = opt_float(summary.get("duration"), 3) or existing_doc.get("duration_seconds")
                gap_mps = opt_float(summary.get("avgGradeAdjustedSpeed"), 4)
                total_work_kcal = opt_float(summary.get("totalWork"), 2)
                # Convert totalWork (kcal of mechanical work) -> kJ (* 4.184), or fallback to avg_power * dur / 1000
                avg_pwr = opt_float(summary.get("averagePower"), 1)
                work_kj = (
                    round((avg_pwr * dur_seconds) / 1000.0, 1)
                    if avg_pwr and dur_seconds
                    else (round(total_work_kcal * 4.184, 1) if total_work_kcal else None)
                )
                raw_rpe = opt_float(summary.get("directWorkoutRpe"))
                # Garmin encodes RPE 10..100 (steps of 10 -> 1..10 Borg CR10)
                rpe_10 = round(raw_rpe / 10.0, 1) if raw_rpe and raw_rpe > 10 else raw_rpe

                # Multi-sport metrics detection (Cycling & Swimming)
                act_type_lower = str(act_type).lower()
                is_cycling = "cycl" in act_type_lower or "bik" in act_type_lower
                cycling_doc = None
                bike_cad = opt_float(summary.get("averageBikingCadenceInRPM")) or opt_float(summary.get("averageCadence"))
                max_bike_cad = opt_float(summary.get("maxBikingCadenceInRPM")) or opt_float(summary.get("maxCadence"))
                np_pwr = opt_float(summary.get("normalizedPower"))
                vi_val = round(np_pwr / avg_pwr, 2) if (np_pwr and avg_pwr and avg_pwr > 0) else None
                spd_mps = opt_float(summary.get("averageSpeed"), 4)
                spd_kmh = round(spd_mps * 3.6, 2) if spd_mps else None
                if is_cycling or bike_cad is not None or (np_pwr is not None and not ("run" in act_type_lower)):
                    cycling_doc = {
                        "avg_cadence_rpm": bike_cad,
                        "max_cadence_rpm": max_bike_cad,
                        "avg_power_w": avg_pwr,
                        "max_power_w": opt_float(summary.get("maxPower"), 1),
                        "normalized_power_w": np_pwr,
                        "functional_threshold_power": opt_int(summary.get("functionalThresholdPower")),
                        "training_stress_score": opt_float(summary.get("trainingStressScore"), 1),
                        "intensity_factor": opt_float(summary.get("intensityFactor"), 3),
                        "variability_index": vi_val,
                        "total_work_kj": work_kj,
                        "left_right_balance": summary.get("leftRightBalance"),
                        "speed_kmh": spd_kmh,
                    }

                swimming_doc = None
                if is_swim or summary.get("averageSWOLF") is not None or summary.get("poolLength") is not None:
                    pool_len_m = opt_float(summary.get("poolLength"), 1)
                    act_lengths = opt_int(summary.get("numberOfActiveLengths") or summary.get("activeLengths")) or (
                        len(parsed_length_splits) if parsed_length_splits else None
                    )
                    tot_lengths = opt_int(summary.get("totalLengths") or summary.get("numberOfActiveLengths")) or act_lengths
                    tot_strokes = opt_int(summary.get("totalNumberOfStrokes") or summary.get("totalStrokes"))
                    if tot_strokes is None and parsed_length_splits:
                        s_sum = sum(l["stroke_count"] for l in parsed_length_splits if l.get("stroke_count"))
                        if s_sum > 0:
                            tot_strokes = s_sum
                    avg_strokes_len = opt_float(summary.get("averageStrokes"), 1)
                    raw_dps = opt_float(summary.get("averageStrokeDistance"), 2)
                    if raw_dps and raw_dps > 0:
                        dps_m = raw_dps
                    elif dist_meters and tot_strokes and tot_strokes > 0:
                        dps_m = round(dist_meters / tot_strokes, 2)
                    elif pool_len_m and avg_strokes_len and avg_strokes_len > 0:
                        dps_m = round(pool_len_m / avg_strokes_len, 2)
                    else:
                        dps_m = None
                    swim_cad = opt_float(
                        summary.get("averageSwimCadence") or summary.get("averageSwimCadenceInStrokesPerMinute"), 1
                    )
                    best_swolf_val = opt_int(summary.get("bestSWOLF"))
                    if (best_swolf_val is None or best_swolf_val < 15) and parsed_length_splits:
                        valid_swolfs = [
                            l["swolf"]
                            for l in parsed_length_splits
                            if l.get("swolf") and l["swolf"] >= 15 and (l.get("duration_seconds") or 0) >= 8.0
                        ]
                        if valid_swolfs:
                            best_swolf_val = min(valid_swolfs)
                    mov_dur = opt_float(summary.get("movingDuration"), 3) or dur_seconds
                    swimming_doc = {
                        "pool_length_meters": pool_len_m,
                        "total_lengths": tot_lengths,
                        "active_lengths": act_lengths,
                        "average_swolf": opt_int(summary.get("averageSWOLF")),
                        "best_swolf": best_swolf_val,
                        "total_strokes": tot_strokes,
                        "average_strokes_per_length": avg_strokes_len,
                        "average_stroke_distance_m": dps_m,
                        "distance_per_stroke_m": dps_m,
                        "average_swim_cadence_spm": swim_cad,
                        "max_swim_cadence_spm": opt_float(summary.get("maxSwimCadence"), 1),
                        "avg_pace_100m": format_swim_pace(dist_meters, mov_dur),
                        "stroke_type": summary.get("strokeType") or "FREESTYLE",
                        "length_splits": parsed_length_splits if parsed_length_splits else None,
                    }

                enriched_doc = {
                    "schema_version": 2,
                    "activity_id": aid,
                    "name": act_full.get("activityName") or existing_doc.get("name") or "Actividad",
                    "location_name": act_full.get("locationName"),
                    "activity_type": act_type,
                    "start_time": summary.get("startTimeLocal") or existing_doc.get("start_time"),
                    "start_lat": opt_float(summary.get("startLatitude"), 6),
                    "start_lon": opt_float(summary.get("startLongitude"), 6),
                    "end_lat": opt_float(summary.get("endLatitude"), 6),
                    "end_lon": opt_float(summary.get("endLongitude"), 6),
                    "duration_seconds": dur_seconds,
                    "moving_duration_seconds": opt_float(summary.get("movingDuration"), 3),
                    "distance_meters": dist_meters,
                    "avg_heart_rate": opt_float(summary.get("averageHR"), 1) or existing_doc.get("avg_heart_rate"),
                    "max_heart_rate": opt_float(summary.get("maxHR"), 1) or existing_doc.get("max_heart_rate"),
                    "min_heart_rate": opt_float(summary.get("minHR"), 1),
                    "avg_power": avg_pwr,
                    "max_power": opt_float(summary.get("maxPower"), 1),
                    "normalised_power": opt_float(summary.get("normalizedPower"), 1),
                    "calories": opt_float(summary.get("calories"), 1),
                    "bmr_calories": opt_float(summary.get("bmrCalories"), 1),
                    "elevation_gain_meters": opt_float(summary.get("elevationGain"), 1) or 0.0,
                    "elevation_loss_meters": opt_float(summary.get("elevationLoss"), 1) or 0.0,
                    "min_elevation_meters": opt_float(summary.get("minElevation"), 1),
                    "max_elevation_meters": opt_float(summary.get("maxElevation"), 1),
                    "avg_speed_mps": opt_float(summary.get("averageSpeed"), 4),
                    "max_speed_mps": opt_float(summary.get("maxSpeed"), 4),
                    "avg_gap_speed_mps": gap_mps,
                    "avg_pace_min_km": format_pace(dist_meters, dur_seconds) if not is_swim else None,
                    "avg_gap_pace_min_km": format_speed_pace(gap_mps) if (not is_swim and gap_mps) else None,
                    "training_effect_aerobic": opt_float(summary.get("trainingEffect"), 2),
                    "training_effect_anaerobic": opt_float(summary.get("anaerobicTrainingEffect"), 2) or 0.0,
                    "running_dynamics": {
                        "avg_cadence_spm": opt_float(summary.get("averageRunCadence"), 1),
                        "max_cadence_spm": opt_float(summary.get("maxRunCadence"), 1),
                        "avg_ground_contact_time_ms": opt_float(summary.get("groundContactTime"), 1),
                        "avg_stride_length_cm": opt_float(summary.get("strideLength"), 1),
                        "avg_vertical_oscillation_cm": opt_float(summary.get("verticalOscillation"), 2),
                        "avg_vertical_ratio_pct": opt_float(summary.get("verticalRatio"), 2),
                        "steps": opt_int(summary.get("steps")),
                    },
                    "physiological_impact": {
                        "garmin_training_load": opt_float(summary.get("activityTrainingLoad"), 2),
                        "training_effect_label": summary.get("trainingEffectLabel"),
                        "aerobic_te_message": summary.get("aerobicTrainingEffectMessage"),
                        "anaerobic_te_message": summary.get("anaerobicTrainingEffectMessage"),
                        "total_work_kj": work_kj,
                        "recovery_hr_2min_bpm": opt_int(summary.get("recoveryHeartRate")),
                        "water_estimated_ml": opt_int(summary.get("waterEstimated")),
                        "body_battery_delta": opt_int(summary.get("differenceBodyBattery")),
                        "workout_rpe": rpe_10,
                        "workout_feel": opt_int(summary.get("directWorkoutFeel")),
                        "moderate_intensity_min": opt_int(summary.get("moderateIntensityMinutes")),
                        "vigorous_intensity_min": opt_int(summary.get("vigorousIntensityMinutes")),
                    },
                    "weather": weather_doc,
                    "cycling_metrics": cycling_doc,
                    "swimming_metrics": swimming_doc,
                    "splits": parsed_splits,
                    "typed_splits": parsed_typed_splits,
                    "hr_zones": parsed_hr_zones,
                    "power_zones": parsed_power_zones,
                    "strength_sets": strength_sets if isinstance(strength_sets, dict) else None,
                    "has_stream": stream_path.exists(),
                }
                act_path.write_text(json.dumps(enriched_doc, indent=2, ensure_ascii=False), encoding="utf-8")
                updated_count += 1

        if need_stream_fetch:
            details_1hz = api.call("get_activity_details", aid, maxchart=1500, maxpoly=1500)
            if isinstance(details_1hz, dict):
                stream_doc = extract_1hz_stream(details_1hz, aid)
                if stream_doc and stream_doc["sample_count"] > 5:
                    stream_path.write_text(
                        json.dumps(stream_doc, separators=(",", ":"), ensure_ascii=False),
                        encoding="utf-8",
                    )
                    streamed_count += 1
                    # Mark has_stream = True on activity file
                    if act_path.exists():
                        try:
                            adoc = json.loads(act_path.read_text(encoding="utf-8"))
                            adoc["has_stream"] = True
                            act_path.write_text(json.dumps(adoc, indent=2, ensure_ascii=False), encoding="utf-8")
                        except Exception:
                            pass

    # Rebuild _index.json from all activity files on disk
    new_index = []
    for fpath in ACTIVITIES_DIR.glob("*.json"):
        if fpath.name == "_index.json":
            continue
        try:
            doc = json.loads(fpath.read_text(encoding="utf-8"))
            if is_myfitnesspal_activity(doc):
                fpath.unlink(missing_ok=True)
                (STREAMS_DIR / fpath.name).unlink(missing_ok=True)
                continue
            aid = str(doc.get("activity_id") or fpath.stem)
            dist_m = opt_float(doc.get("distance_meters"))
            dur_s = opt_float(doc.get("duration_seconds"))
            st_raw = str(doc.get("start_time") or "").replace("T", " ")[:19]
            rd = doc.get("running_dynamics") or {}
            pi = doc.get("physiological_impact") or {}
            wdoc = doc.get("weather") or {}
            has_str = (STREAMS_DIR / f"{aid}.json").exists()

            new_index.append({
                "activity_id": aid,
                "name": doc.get("name") or "Actividad",
                "location_name": doc.get("location_name"),
                "activity_type": doc.get("activity_type") or "running",
                "start_time": st_raw,
                "distance_km": round(dist_m / 1000.0, 2) if dist_m else 0.0,
                "duration_min": round(dur_s / 60.0, 1) if dur_s else 0.0,
                "duration_seconds": dur_s,
                "avg_pace": doc.get("avg_pace_min_km"),
                "avg_pace_min_km": doc.get("avg_pace_min_km"),
                "avg_gap_pace_min_km": doc.get("avg_gap_pace_min_km"),
                "avg_speed_mps": doc.get("avg_speed_mps"),
                "avg_gap_speed_mps": doc.get("avg_gap_speed_mps"),
                "avg_heart_rate": opt_int(doc.get("avg_heart_rate")),
                "max_heart_rate": opt_int(doc.get("max_heart_rate")),
                "avg_power": opt_int(doc.get("avg_power")),
                "normalised_power": opt_int(doc.get("normalised_power")),
                "elevation_gain_meters": opt_float(doc.get("elevation_gain_meters"), 1) or 0.0,
                "calories": opt_int(doc.get("calories")),
                "training_effect_aerobic": opt_float(doc.get("training_effect_aerobic"), 1),
                "training_effect_anaerobic": opt_float(doc.get("training_effect_anaerobic"), 1),
                "garmin_training_load": opt_float(pi.get("garmin_training_load"), 1),
                "training_effect_label": pi.get("training_effect_label"),
                "total_work_kj": opt_float(pi.get("total_work_kj"), 1),
                "recovery_hr_2min_bpm": opt_int(pi.get("recovery_hr_2min_bpm")),
                "avg_cadence_spm": opt_float(rd.get("avg_cadence_spm"), 1),
                "avg_gct_ms": opt_float(rd.get("avg_ground_contact_time_ms"), 1),
                "avg_stride_cm": opt_float(rd.get("avg_stride_length_cm"), 1),
                "avg_vert_osc_cm": opt_float(rd.get("avg_vertical_oscillation_cm"), 2),
                "avg_vert_ratio_pct": opt_float(rd.get("avg_vertical_ratio_pct"), 2),
                "temp_c": opt_float(wdoc.get("temp_c"), 1),
                "humidity_pct": opt_float(wdoc.get("humidity_pct"), 0),
                "has_full_details": True,
                "has_stream": has_str,
                "schema_version": doc.get("schema_version", 1),
                "file_path": f"data/activities/{aid}.json",
            })
        except Exception as exc:
            sys.stderr.write(f"[WARN] Could not index {fpath.name}: {exc}\n")

    new_index.sort(key=lambda x: x.get("start_time") or "", reverse=True)
    index_path.write_text(json.dumps(new_index, indent=2, ensure_ascii=False), encoding="utf-8")
    return {
        "updated_activities": updated_count,
        "streamed_activities": streamed_count,
        "total_indexed": len(new_index),
        "latest_activity": new_index[0] if new_index else None,
    }


def evaluate_traffic_light(
    readiness_score: float | None,
    hrv_status: str,
    consecutive_unbalanced: int,
    sleep_hours: float | None,
    sleep_score: float | None,
    morning_bb: float | None,
    rhr_delta: float | None,
) -> dict[str, str]:
    if (
        (readiness_score is not None and readiness_score < 50)
        or hrv_status == "LOW"
        or consecutive_unbalanced >= 3
        or (sleep_hours is not None and sleep_hours < 6.0)
        or (sleep_score is not None and sleep_score < 60)
        or (morning_bb is not None and morning_bb < 50)
        or (rhr_delta is not None and rhr_delta >= 4.0)
    ):
        return {
            "traffic_light": "ROJO",
            "headline": "Descanso obligatorio: fatiga autonómica o recuperación insuficiente",
            "target_intensity": "Descanso / Recuperación Pasiva (No correr)",
        }

    if (
        (readiness_score is not None and readiness_score < 75)
        or hrv_status == "UNBALANCED"
        or (sleep_hours is not None and sleep_hours < 7.0)
        or (sleep_score is not None and sleep_score < 75)
        or (morning_bb is not None and morning_bb < 80)
        or (rhr_delta is not None and rhr_delta > 2.0)
    ):
        return {
            "traffic_light": "AMARILLO",
            "headline": "Precaución fisiológica: priorizar rodaje aeróbico suave",
            "target_intensity": "Baja a Moderada (Zona 2 - Base Aeróbica)",
        }

    return {
        "traffic_light": "VERDE",
        "headline": "Recuperación óptima: luz verde para sesión de calidad o volumen",
        "target_intensity": "Moderada a Alta (Zona 3-5 / Calidad o Tirada Larga)",
    }


def sync_daily_health(
    api: PoliteGarmin,
    profile_doc: dict[str, Any],
    today_str: str,
    enrich_days: int = 16,
    force: bool = False,
) -> dict[str, Any]:
    DAILY_DIR.mkdir(parents=True, exist_ok=True)
    end_d = Date.fromisoformat(today_str)

    # Determine missing dates since latest daily + recent enrich window
    existing_dates = sorted([p.stem for p in DAILY_DIR.glob("*.json") if len(p.stem) == 10])
    earliest_recorded = Date.fromisoformat(existing_dates[0]) if existing_dates else (end_d - timedelta(days=35))
    earliest_bound = max(earliest_recorded, end_d - timedelta(days=90))

    target_date_set: set[str] = set()

    # 1. Rellenar huecos: cualquier jornada histórica dentro del rango que falte en disco
    scan_cur = earliest_bound
    while scan_cur <= end_d:
        d_str = scan_cur.isoformat()
        fpath = DAILY_DIR / f"{d_str}.json"
        if not fpath.exists() or force:
            target_date_set.add(d_str)
        else:
            try:
                doc = json.loads(fpath.read_text(encoding="utf-8"))
                if doc.get("schema_version") != 2:
                    target_date_set.add(d_str)
            except Exception:
                target_date_set.add(d_str)
        scan_cur += timedelta(days=1)

    # 2. Ventana de enriquecimiento reciente (mínimo los últimos 3 días para consolidar sueño/HRV)
    enrich_start = end_d - timedelta(days=max(3, enrich_days - 1))
    cur = enrich_start
    while cur <= end_d:
        target_date_set.add(cur.isoformat())
        cur += timedelta(days=1)

    # 3. Incluir siempre la fecha de hoy
    target_date_set.add(today_str)

    target_dates: list[str] = sorted(list(target_date_set))

    if not target_dates:
        return {"updated_days": 0, "total_days": len(existing_dates), "latest_date": existing_dates[-1] if existing_dates else today_str}

    emit_progress("health_range", f"Obteniendo HRV y estado de entrenamiento para {len(target_dates)} jornadas...", 72)

    # Bulk HRV range adaptado para cubrir todas las fechas objetivo
    min_target_d = Date.fromisoformat(target_dates[0])
    hrv_range_start = min(min_target_d - timedelta(days=3), end_d - timedelta(days=34)).isoformat()
    hrv_range_raw = api.call("get_hrv_data_range", hrv_range_start, today_str) or {}
    hrv_by_date: dict[str, dict[str, Any]] = {}
    if isinstance(hrv_range_raw, dict):
        for s in hrv_range_raw.get("hrvSummaries") or []:
            if isinstance(s, dict) and s.get("calendarDate"):
                hrv_by_date[s["calendarDate"]] = s

    # Compute trailing RHR baseline from existing files
    rhr_vals = []
    for p in sorted(DAILY_DIR.glob("*.json"))[-28:]:
        try:
            jd = json.loads(p.read_text(encoding="utf-8"))
            rv = (jd.get("rhr") or {}).get("resting_hr_bpm")
            if rv:
                rhr_vals.append(float(rv))
        except Exception:
            pass
    baseline_rhr = sum(rhr_vals) / len(rhr_vals) if rhr_vals else 44.5

    preds = profile_doc.get("race_predictions") or {}
    vo2_fallback = profile_doc.get("vo2_max_running")

    consecutive_unbalanced = 0
    for idx_d, d_str in enumerate(target_dates):
        pct = min(95, 75 + int(((idx_d + 1) / len(target_dates)) * 20))
        emit_progress("health_day", f"Sincronizando biometría profunda {d_str} ({idx_d + 1}/{len(target_dates)})...", pct)

        fpath = DAILY_DIR / f"{d_str}.json"
        existing: dict[str, Any] = {}
        if fpath.exists():
            try:
                existing = json.loads(fpath.read_text(encoding="utf-8"))
            except Exception:
                existing = {}

        sleep_raw = api.call("get_sleep_data", d_str) or {}
        readiness_raw = api.call("get_training_readiness", d_str)
        user_sum = api.call("get_user_summary", d_str) or {}
        bb_raw = api.call("get_body_battery", d_str, d_str)
        tstatus_raw = api.call("get_training_status", d_str) or {}
        resp_raw = api.call("get_respiration_data", d_str) or {}

        sleep_dto = sleep_raw.get("dailySleepDTO") or {} if isinstance(sleep_raw, dict) else {}
        sleep_scores = sleep_dto.get("sleepScores") or {}
        overall_sleep_score = (
            opt_int((sleep_scores.get("overall") or {}).get("value"))
            if isinstance(sleep_scores, dict)
            else None
        ) or opt_int(existing.get("sleep", {}).get("score"))
        sleep_quality = (
            (sleep_scores.get("overall") or {}).get("qualifierKey")
            if isinstance(sleep_scores, dict)
            else None
        ) or existing.get("sleep", {}).get("quality")

        sleep_sec = opt_int(sleep_dto.get("sleepTimeSeconds"))
        dur_hours = round(sleep_sec / 3600.0, 2) if sleep_sec is not None else existing.get("sleep", {}).get("duration_hours")

        # Extract 5-min overnight HRV curve & linear slope (ms/hour)
        hrv_points_raw = sleep_raw.get("hrvData") or [] if isinstance(sleep_raw, dict) else []
        hrv_timeline = []
        if isinstance(hrv_points_raw, list) and hrv_points_raw:
            t0 = opt_float(hrv_points_raw[0].get("startGMT")) or 0.0
            for pt in hrv_points_raw:
                if not isinstance(pt, dict) or pt.get("value") is None:
                    continue
                tg = opt_float(pt.get("startGMT")) or t0
                offset_min = round((tg - t0) / 60000.0, 1) if t0 else 0.0
                hrv_timeline.append({"offset_min": offset_min, "hrv_ms": opt_float(pt.get("value"), 1)})

        # Extract compact sleep hypnogram levels
        levels_raw = sleep_raw.get("sleepLevels") or [] if isinstance(sleep_raw, dict) else []
        hypnogram = []
        if isinstance(levels_raw, list):
            for lv in levels_raw:
                if not isinstance(lv, dict):
                    continue
                hypnogram.append({
                    "start": (lv.get("startGMT") or "")[-8:-4] if lv.get("startGMT") else None,
                    "start_iso": lv.get("startGMT"),
                    "end_iso": lv.get("endGMT"),
                    "stage": opt_int(lv.get("activityLevel")),  # 0=Deep, 1=Light, 2=REM, 3=Awake
                })

        sleep_need_obj = sleep_dto.get("sleepNeed") or {}
        sleep_need_min = opt_int(sleep_need_obj.get("actual")) if isinstance(sleep_need_obj, dict) else None
        nap_sec = opt_int(sleep_dto.get("napTimeSeconds")) or 0

        # Readiness parsing (Garmin returns a list of readiness entries through the day; morning waking entry preferred)
        r_entry = None
        if isinstance(readiness_raw, list) and readiness_raw:
            waking = [r for r in readiness_raw if isinstance(r, dict) and r.get("AfterWakeupFeedback") or r.get("inputContext") == "AFTER_WAKEUP_RESET"]
            r_entry = waking[0] if waking else readiness_raw[0]
        elif isinstance(readiness_raw, dict):
            r_entry = readiness_raw

        readiness_score = opt_int(r_entry.get("score")) if isinstance(r_entry, dict) else existing.get("readiness", {}).get("score")
        readiness_level = r_entry.get("level") if isinstance(r_entry, dict) else existing.get("readiness", {}).get("level")
        rec_raw = opt_float(r_entry.get("recoveryTime")) if isinstance(r_entry, dict) else None
        # Garmin recoveryTime is in minutes when > 120 in raw API, or hours if small
        rec_hours = int(round(rec_raw / 60.0)) if (rec_raw is not None and rec_raw > 96) else (opt_int(rec_raw) if rec_raw is not None else existing.get("readiness", {}).get("recovery_time_hours", 0))

        # HRV Summary
        hrv_sum = hrv_by_date.get(d_str) or {}
        baseline_obj = hrv_sum.get("baseline") or {}
        hrv_avg_ms = (
            opt_float(hrv_sum.get("lastNightAvg"), 1)
            or opt_float(sleep_raw.get("avgOvernightHrv") if isinstance(sleep_raw, dict) else None, 1)
            or existing.get("hrv", {}).get("last_night_avg_ms")
        )
        hrv_5m_high = opt_float(hrv_sum.get("lastNight5MinHigh"), 1)
        hrv_status = hrv_sum.get("status") or (sleep_raw.get("hrvStatus") if isinstance(sleep_raw, dict) else None) or existing.get("hrv", {}).get("status") or "BALANCED"

        if hrv_status in ("UNBALANCED", "LOW"):
            consecutive_unbalanced += 1
        else:
            consecutive_unbalanced = 0

        # Body Battery parsing
        bb_entry = bb_raw[0] if (isinstance(bb_raw, list) and bb_raw and isinstance(bb_raw[0], dict)) else (bb_raw if isinstance(bb_raw, dict) else {})
        bb_charged = opt_int(bb_entry.get("charged")) or opt_int(user_sum.get("bodyBatteryChargedValue")) or existing.get("body_battery", {}).get("overnight_recharge")
        bb_drained = opt_int(bb_entry.get("drained")) or opt_int(user_sum.get("bodyBatteryDrainedValue"))
        bb_high = opt_int(user_sum.get("bodyBatteryHighestValue")) or existing.get("body_battery", {}).get("morning_level")
        bb_low = opt_int(user_sum.get("bodyBatteryLowestValue"))

        # RHR
        rhr_val = (
            opt_int(user_sum.get("restingHeartRate"))
            or opt_int(sleep_raw.get("restingHeartRate") if isinstance(sleep_raw, dict) else None)
            or existing.get("rhr", {}).get("resting_hr_bpm")
        )
        rhr_delta = round(rhr_val - baseline_rhr, 1) if rhr_val is not None else existing.get("rhr", {}).get("rhr_vs_baseline_bpm")

        # Training Load from tstatus_raw
        ts_map = ((tstatus_raw.get("mostRecentTrainingStatus") or {}).get("latestTrainingStatusData")) or {}
        acute_load = existing.get("training_load", {}).get("acute_load")
        chronic_load = existing.get("training_load", {}).get("chronic_load")
        t_phrase = existing.get("training_load", {}).get("training_status")
        acwr_garmin = None
        for _, tsd in ts_map.items():
            if isinstance(tsd, dict):
                atl_dto = tsd.get("acuteTrainingLoadDTO") or {}
                acute_load = opt_float(atl_dto.get("dailyTrainingLoadAcute"), 1) or acute_load
                chronic_load = opt_float(atl_dto.get("dailyTrainingLoadChronic"), 1) or chronic_load
                acwr_garmin = opt_float(atl_dto.get("dailyAcuteChronicWorkloadRatio"), 2)
                t_phrase = tsd.get("trainingStatusFeedbackPhrase") or t_phrase
                if tsd.get("primaryTrainingDevice"):
                    break

        vo2_day = (
            opt_float((((tstatus_raw.get("mostRecentVO2Max") or {}).get("generic")) or {}).get("vo2MaxPreciseValue"), 1)
            or existing.get("running_fitness", {}).get("vo2_max")
            or vo2_fallback
        )

        # Stress & Steps/NEAT from user_sum
        stress_doc = {
            "avg_stress": opt_int(user_sum.get("averageStressLevel")),
            "max_stress": opt_int(user_sum.get("maxStressLevel")),
            "rest_minutes": round((opt_float(user_sum.get("restStressDuration")) or 0) / 60.0) if user_sum.get("restStressDuration") else None,
            "low_minutes": round((opt_float(user_sum.get("lowStressDuration")) or 0) / 60.0) if user_sum.get("lowStressDuration") else None,
            "medium_minutes": round((opt_float(user_sum.get("mediumStressDuration")) or 0) / 60.0) if user_sum.get("mediumStressDuration") else None,
            "high_minutes": round((opt_float(user_sum.get("highStressDuration")) or 0) / 60.0) if user_sum.get("highStressDuration") else None,
        }

        steps_doc = {
            "total_steps": opt_int(user_sum.get("totalSteps")),
            "step_goal": opt_int(user_sum.get("dailyStepGoal")),
            "total_calories": opt_int(user_sum.get("totalKilocalories")),
            "active_calories": opt_int(user_sum.get("activeKilocalories")),
            "bmr_calories": opt_int(user_sum.get("bmrKilocalories")),
            "floors_climbed": opt_float(user_sum.get("floorsAscended"), 1),
            "moderate_intensity_min": opt_int(user_sum.get("moderateIntensityMinutes")),
            "vigorous_intensity_min": opt_int(user_sum.get("vigorousIntensityMinutes")),
        }

        respiration_doc = {
            "avg_sleep_brpm": opt_float(resp_raw.get("avgSleepRespirationValue") or sleep_dto.get("averageRespirationValue"), 1),
            "avg_waking_brpm": opt_float(resp_raw.get("avgWakingRespirationValue"), 1),
            "lowest_brpm": opt_float(resp_raw.get("lowestRespirationValue") or sleep_dto.get("lowestRespirationValue"), 1),
            "highest_brpm": opt_float(resp_raw.get("highestRespirationValue") or sleep_dto.get("highestRespirationValue"), 1),
        }

        decision = evaluate_traffic_light(
            readiness_score=readiness_score,
            hrv_status=hrv_status,
            consecutive_unbalanced=consecutive_unbalanced,
            sleep_hours=dur_hours,
            sleep_score=overall_sleep_score,
            morning_bb=bb_high,
            rhr_delta=rhr_delta,
        )

        record = {
            "$schema": "http://json-schema.org/draft-07/schema#",
            "schema_version": 2,
            "date": d_str,
            "timestamp": datetime.now().isoformat() if d_str == today_str else f"{d_str}T23:59:00+01:00",
            "readiness": {
                "score": readiness_score,
                "level": readiness_level,
                "recovery_time_hours": rec_hours or 0,
                "feedback_short": r_entry.get("feedbackShort") if isinstance(r_entry, dict) else None,
            },
            "hrv": {
                "last_night_avg_ms": hrv_avg_ms,
                "last_night_5min_high_ms": hrv_5m_high,
                "status": hrv_status,
                "baseline_low": opt_float(baseline_obj.get("balancedLow"), 1) or existing.get("hrv", {}).get("baseline_low") or 80.0,
                "baseline_high": opt_float(baseline_obj.get("balancedUpper"), 1) or existing.get("hrv", {}).get("baseline_high") or 108.0,
                "seven_day_avg_ms": opt_float(hrv_sum.get("weeklyAvg"), 1) or existing.get("hrv", {}).get("seven_day_avg_ms"),
            },
            "sleep": {
                "score": overall_sleep_score,
                "quality": sleep_quality,
                "duration_hours": dur_hours,
                "deep_minutes": round(sleep_dto["deepSleepSeconds"] / 60) if sleep_dto.get("deepSleepSeconds") is not None else existing.get("sleep", {}).get("deep_minutes"),
                "rem_minutes": round(sleep_dto["remSleepSeconds"] / 60) if sleep_dto.get("remSleepSeconds") is not None else existing.get("sleep", {}).get("rem_minutes"),
                "light_minutes": round(sleep_dto["lightSleepSeconds"] / 60) if sleep_dto.get("lightSleepSeconds") is not None else existing.get("sleep", {}).get("light_minutes"),
                "awake_minutes": round(sleep_dto["awakeSleepSeconds"] / 60) if sleep_dto.get("awakeSleepSeconds") is not None else existing.get("sleep", {}).get("awake_minutes", 0),
                "nap_minutes": round(nap_sec / 60),
                "sleep_need_minutes": sleep_need_min,
                "restless_moments": opt_int(sleep_raw.get("restlessMomentsCount") if isinstance(sleep_raw, dict) else None),
                "avg_sleep_stress": opt_float(sleep_dto.get("avgSleepStress"), 1),
                "avg_respiration": opt_float(sleep_dto.get("averageRespirationValue"), 1),
                "avg_spo2": opt_float(sleep_dto.get("averageSpO2Value"), 1),
                "lowest_spo2": opt_int(sleep_dto.get("lowestSpO2Value")),
                "bedtime_timestamp_local": opt_int(sleep_dto.get("sleepStartTimestampLocal")),
                "waketime_timestamp_local": opt_int(sleep_dto.get("sleepEndTimestampLocal")),
                "insight": sleep_dto.get("sleepScoreFeedback"),
            },
            "sleep_kinetics": {
                "hrv_5min_curve": hrv_timeline,
                "hypnogram": hypnogram,
            },
            "body_battery": {
                "morning_level": bb_high,
                "lowest_level": bb_low,
                "overnight_recharge": bb_charged,
                "daily_drain": bb_drained,
            },
            "rhr": {
                "resting_hr_bpm": rhr_val,
                "rhr_vs_baseline_bpm": rhr_delta,
                "max_hr_day_bpm": opt_int(user_sum.get("maxHeartRate")),
                "min_hr_day_bpm": opt_int(user_sum.get("minHeartRate")),
            },
            "stress": stress_doc,
            "respiration": respiration_doc,
            "steps_neat": steps_doc,
            "training_load": {
                "acute_load": acute_load,
                "chronic_load": chronic_load,
                "garmin_acwr": acwr_garmin,
                "training_status": t_phrase,
            },
            "running_fitness": {
                "vo2_max": vo2_day,
                "fitness_age": existing.get("running_fitness", {}).get("fitness_age") or 18,
                "predicted_5k_seconds": existing.get("running_fitness", {}).get("predicted_5k_seconds") or preds.get("5k"),
                "predicted_10k_seconds": existing.get("running_fitness", {}).get("predicted_10k_seconds") or preds.get("10k"),
                "predicted_half_marathon_seconds": existing.get("running_fitness", {}).get("predicted_half_marathon_seconds") or preds.get("half_marathon"),
                "predicted_marathon_seconds": existing.get("running_fitness", {}).get("predicted_marathon_seconds") or preds.get("marathon"),
            },
            "coaching_decision": decision,
        }
        fpath.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")

    all_daily_files = sorted([p.stem for p in DAILY_DIR.glob("*.json") if len(p.stem) == 10])
    return {
        "updated_days": len(target_dates),
        "total_days": len(all_daily_files),
        "latest_date": all_daily_files[-1] if all_daily_files else today_str,
        "first_date": all_daily_files[0] if all_daily_files else today_str,
    }


def resolve_token_candidates() -> list[str]:
    """
    Returns candidate token directories ordered by freshest modification time (newest mtime first).
    Includes project-level shared directory (synced by Google Drive across PCs), environment vars,
    and local user profile paths (.garmin_mcp_tokens, .garminconnect, etc.).
    """
    user_home = Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or "")
    raw_dirs: list[Path | None] = []

    # 1. Environment variables if specified
    if os.environ.get("GARMIN_TOKEN_DIR"):
        raw_dirs.append(Path(os.environ["GARMIN_TOKEN_DIR"]))
    if os.environ.get("GARMINTOKENS"):
        raw_dirs.append(Path(os.environ["GARMINTOKENS"]))

    # 2. Project-level shared directories (synced across PCs via Google Drive!)
    raw_dirs.extend([
        ROOT_DIR / ".garmin_tokens",
        ROOT_DIR / "tokens",
        ROOT_DIR / ".tokens",
        ROOT_DIR / "data" / ".tokens",
    ])

    # 3. User profile directories on local machine
    app_data = os.environ.get("APPDATA")
    local_app_data = os.environ.get("LOCALAPPDATA")
    raw_dirs.extend([
        user_home / ".garmin_mcp_tokens",
        user_home / ".garminconnect",
        user_home / ".garmin",
        Path(app_data) / "garmin_tokens" if app_data else None,
        Path(local_app_data) / "garminconnect" if local_app_data else None,
    ])

    valid_dirs: list[tuple[float, str]] = []
    seen: set[str] = set()

    for p in raw_dirs:
        if not p:
            continue
        try:
            resolved_str = str(p.resolve()) if p.exists() else str(p)
            if resolved_str in seen:
                continue
            seen.add(resolved_str)

            if p.is_dir():
                token_file = p / "garmin_tokens.json"
                if token_file.exists():
                    mtime = token_file.stat().st_mtime
                    valid_dirs.append((mtime, str(p)))
                else:
                    json_tokens = list(p.glob("*token*.json"))
                    if json_tokens:
                        mtime = max(t.stat().st_mtime for t in json_tokens)
                        valid_dirs.append((mtime, str(p)))
        except Exception:
            pass

    # Sort candidates by modification time descending (newest first)
    valid_dirs.sort(key=lambda x: x[0], reverse=True)
    candidates = [d[1] for d in valid_dirs]

    # Defaults if candidates are empty or to provide fallbacks
    default_fallbacks = [
        str(ROOT_DIR / ".garmin_tokens"),
        str(user_home / ".garmin_mcp_tokens"),
        str(user_home / ".garminconnect"),
    ]
    for df in default_fallbacks:
        if df not in candidates:
            candidates.append(df)

    return candidates


def resolve_token_dir() -> str:
    candidates = resolve_token_candidates()
    return candidates[0] if candidates else str(ROOT_DIR / ".garmin_tokens")


def main() -> None:
    parser = argparse.ArgumentParser(description="Garmin Running Lab v2 Deep Collector")
    parser.add_argument("--limit", type=int, default=50, help="Recent activities to inspect")
    parser.add_argument("--enrich-activities", type=int, default=20, help="Max activities to enrich to v2")
    parser.add_argument("--stream-limit", type=int, default=25, help="Max recent activities to download 1Hz streams")
    parser.add_argument("--enrich-days", type=int, default=16, help="Recent daily files to enrich to v2")
    parser.add_argument("--force", action="store_true", help="Force re-download even if v2 exists")
    args = parser.parse_args()

    token_dir = resolve_token_dir()

    emit_progress("init", "Conectando con sesión segura OAuth de Garmin Connect...", 2)
    api = PoliteGarmin(token_dir=token_dir)
    today_str = Date.today().isoformat()

    profile_doc = sync_athlete_profile(api, today_str)
    act_res = sync_activities(
        api,
        limit=args.limit,
        enrich_limit=args.enrich_activities,
        stream_limit=args.stream_limit,
        force=args.force,
    )
    daily_res = sync_daily_health(
        api,
        profile_doc=profile_doc,
        today_str=today_str,
        enrich_days=args.enrich_days,
        force=args.force,
    )

    # Update sync_state.json
    latest_act = act_res.get("latest_activity") or {}
    stream_files = list(STREAMS_DIR.glob("*.json"))
    sync_state = {
        "schema_version": 2,
        "last_synced_at": datetime.now().isoformat(),
        "activities": {
            "last_activity_id": latest_act.get("activity_id"),
            "last_activity_timestamp": latest_act.get("start_time"),
            "total_indexed": act_res["total_indexed"],
            "detailed_count": act_res["total_indexed"],
            "streams_1hz_count": len(stream_files),
        },
        "daily": {
            "latest_date": daily_res["latest_date"],
            "total_recorded_days": daily_res["total_days"],
            "recorded_range": f"{daily_res.get('first_date', '')} a {daily_res['latest_date']}",
        },
        "athlete_profile_synced": True,
    }
    SYNC_STATE_PATH.write_text(json.dumps(sync_state, indent=2, ensure_ascii=False), encoding="utf-8")

    try:
        mirror_tokens(api.client)
    except Exception:
        pass

    emit_progress("done", "Sincronización profunda Garmin v2 completada con éxito.", 100)
    print(f"[RESULT] {json.dumps({'activities': act_res, 'daily': daily_res}, ensure_ascii=False)}", flush=True)


if __name__ == "__main__":
    main()
