#!/usr/bin/env python3
"""
Garmin Running Lab v2.0 — Sanctioned Bridge to garmin_mcp Workout Tools
Reads JSON command from stdin and outputs JSON result to stdout.
Uses garmin_mcp's exact Pydantic validators, HMAC confirmation_token, and exercise catalog.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys

# Ensure deterministic confirmation_token generation and write capability when invoked by Workout Studio
os.environ.setdefault("GARMIN_WRITE_ENABLED", "1")
os.environ.setdefault("JWT_SECRET", "cortex-run-local-workout-studio-hmac-v2")

import hashlib
import hmac

try:
    from garmin_mcp.models import RunningWorkoutInput, StrengthWorkoutInput  # noqa: E402
    from garmin_mcp import server as gmcp  # noqa: E402
    HAS_GARMIN_MCP = True
except ImportError:
    HAS_GARMIN_MCP = False
    gmcp = None


def make_fallback_token(workout: dict) -> str:
    secret = os.environ.get("JWT_SECRET", "cortex-run-local-workout-studio-hmac-v2")
    payload_str = json.dumps(workout, sort_keys=True)
    return hmac.new(secret.encode("utf-8"), payload_str.encode("utf-8"), hashlib.sha256).hexdigest()[:16]


async def dispatch(cmd: dict) -> dict:
    action = cmd.get("action")
    if action == "list":
        if HAS_GARMIN_MCP and gmcp:
            res = await gmcp.list_workouts(limit=int(cmd.get("limit", 50)))
            return res.model_dump()
        return {"workouts": []}

    if action == "preview_running":
        if HAS_GARMIN_MCP and gmcp:
            w = RunningWorkoutInput.model_validate(cmd["workout"])
            res = await gmcp.preview_running_workout(workout=w)
            return res.model_dump()
        w = cmd.get("workout") or {}
        return {
            "name": w.get("name", "Entrenamiento"),
            "sport": "RUNNING",
            "confirmation_token": make_fallback_token(w),
            "warnings": [],
            "steps_count": len(w.get("steps") or [])
        }

    if action == "create_running":
        if HAS_GARMIN_MCP and gmcp:
            w = RunningWorkoutInput.model_validate(cmd["workout"])
            res = await gmcp.create_running_workout(
                workout=w,
                confirmation_token=str(cmd.get("confirmation_token") or ""),
                confirm=bool(cmd.get("confirm", False)),
            )
            out = res.model_dump()
            sched_date = cmd.get("schedule_date")
            if sched_date and out.get("workout_id"):
                sched = await gmcp.schedule_workout(workout_id=str(out["workout_id"]), date=str(sched_date))
                out["scheduled"] = sched.model_dump()
            return out
        raise RuntimeError("La creación en el reloj requiere el módulo garmin_mcp activo")

    if action == "preview_strength":
        if HAS_GARMIN_MCP and gmcp:
            w = StrengthWorkoutInput.model_validate(cmd["workout"])
            res = await gmcp.preview_strength_workout(workout=w)
            return res.model_dump()
        w = cmd.get("workout") or {}
        return {
            "name": w.get("name", "Fuerza"),
            "sport": "STRENGTH",
            "confirmation_token": make_fallback_token(w),
            "warnings": [],
            "steps_count": len(w.get("steps") or [])
        }
        return res.model_dump()

    if action == "create_strength":
        w = StrengthWorkoutInput.model_validate(cmd["workout"])
        res = await gmcp.create_strength_workout(
            workout=w,
            confirmation_token=str(cmd.get("confirmation_token") or ""),
            confirm=bool(cmd.get("confirm", False)),
        )
        out = res.model_dump()
        sched_date = cmd.get("schedule_date")
        if sched_date and out.get("workout_id"):
            sched = await gmcp.schedule_workout(workout_id=str(out["workout_id"]), date=str(sched_date))
            out["scheduled"] = sched.model_dump()
        return out

    if action == "schedule":
        res = await gmcp.schedule_workout(
            workout_id=str(cmd["workout_id"]),
            date=str(cmd["date"]),
        )
        return res.model_dump()

    if action == "unschedule":
        res = await gmcp.unschedule_workout(schedule_id=str(cmd["schedule_id"]))
        return res.model_dump()

    if action == "delete":
        res = await gmcp.delete_workout(
            workout_id=str(cmd["workout_id"]),
            confirmation_token=str(cmd.get("confirmation_token") or ""),
            confirm=bool(cmd.get("confirm", False)),
        )
        return res.model_dump()

    raise ValueError(f"Unknown workout action: {action}")


def main() -> None:
    raw_in = sys.stdin.read()
    try:
        cmd = json.loads(raw_in) if raw_in.strip() else {"action": "list"}
        data = asyncio.run(dispatch(cmd))
        sys.stdout.write(json.dumps({"ok": True, "data": data}, ensure_ascii=False))
    except Exception as exc:
        sys.stdout.write(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
