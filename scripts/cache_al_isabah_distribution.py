#!/usr/bin/env python3
"""Bind a daily no-op receipt to inputs of a completed ingestion run.

This is an optimization, not a release validator. Only the workflow's final
successful full-verification step may write a receipt. A miss runs the existing
validation/upload/readback/activation pipeline unchanged.
"""

from __future__ import annotations

import argparse
from datetime import date
import hashlib
import json
from pathlib import Path
import re
from typing import Any

from prepare_al_isabah_activation import validate_identity, validate_rollback
from resolve_al_isabah_distribution import resolve_pointer


def input_key(
    consumer_commit: str,
    day: str,
    release: dict[str, Any],
    tag: dict[str, Any],
    rights: dict[str, Any],
    pointer: dict[str, Any],
) -> str:
    if not re.fullmatch(r"[a-f0-9]{40}", consumer_commit):
        raise ValueError("consumer revision must be an immutable commit")
    if date.fromisoformat(day).isoformat() != day:
        raise ValueError("receipt day must use YYYY-MM-DD")
    resolve_pointer(pointer)
    validate_identity(pointer, "active pointer")
    if not all(isinstance(value, dict) for value in (release, tag, rights)):
        raise ValueError("release inputs must be objects")
    # Asset download counters change when the same bytes are fetched. Every
    # other metadata field, including ID, digest, size and update time, remains
    # in the key so a replaced asset or changed release cannot reuse a receipt.
    normalized_release = {**release}
    assets = release.get("assets")
    if not isinstance(assets, list) or not all(isinstance(asset, dict) for asset in assets):
        raise ValueError("release asset metadata is invalid")
    normalized_release["assets"] = [
        {key: value for key, value in asset.items() if key != "download_count"}
        for asset in assets
    ]
    payload = {
        "schemaVersion": 1,
        "environment": "development",
        "consumerCommit": consumer_commit,
        "day": day,
        "release": normalized_release,
        "tag": tag,
        "rights": rights,
        "pointer": pointer,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def receipt_matches(path: Path, key: str) -> bool:
    try:
        receipt = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError):
        return False
    return receipt == {"schemaVersion": 1, "inputKey": key}


def write_receipt(path: Path, key: str) -> None:
    if not re.fullmatch(r"[a-f0-9]{64}", key):
        raise ValueError("invalid receipt key")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"schemaVersion": 1, "inputKey": key}) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("key", "check", "write"))
    parser.add_argument("--consumer-commit", required=True)
    parser.add_argument("--day", required=True)
    parser.add_argument("--release", required=True, type=Path)
    parser.add_argument("--tag", required=True, type=Path)
    parser.add_argument("--rights", required=True, type=Path)
    parser.add_argument("--pointer", required=True, type=Path)
    parser.add_argument("--receipt", type=Path, default=Path(".runtime/ingestion-receipt/verified.json"))
    args = parser.parse_args()
    try:
        inputs = [
            json.loads(path.read_text(encoding="utf-8"))
            for path in (args.release, args.tag, args.rights, args.pointer)
        ]
        key = input_key(args.consumer_commit, args.day, *inputs)
        if args.action == "check":
            print("true" if receipt_matches(args.receipt, key) else "false")
        else:
            if args.action == "write":
                validate_rollback(inputs[-1])
                write_receipt(args.receipt, key)
            print(key)
    except (OSError, UnicodeError, ValueError, RuntimeError):
        parser.error("ingestion receipt inputs are missing or invalid")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
