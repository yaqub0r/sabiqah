#!/usr/bin/env python3
"""Import a pinned content-addressed inventory into the private evidence contract."""

from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import shutil
from pathlib import Path

from preserve_private_evidence import EvidenceError, sha256_file, validate_bundle


def inventory_entries(document: object) -> list[dict]:
    if not isinstance(document, dict) or not isinstance(document.get("artifacts"), list):
        raise EvidenceError("artifact inventory must contain an artifacts array")
    entries = document["artifacts"]
    if not entries:
        raise EvidenceError("artifact inventory must not be empty")
    seen: set[str] = set()
    for entry in entries:
        if not isinstance(entry, dict):
            raise EvidenceError("artifact entries must be objects")
        digest = entry.get("sha256")
        if not isinstance(digest, str) or len(digest) != 64 or any(
            c not in "0123456789abcdef" for c in digest
        ):
            raise EvidenceError("artifact SHA-256 is invalid")
        key = f"sha256/{digest[:2]}/{digest}"
        if entry.get("object_key") != key or key in seen:
            raise EvidenceError("artifact key must be unique and match its SHA-256")
        if type(entry.get("byte_size")) is not int or entry["byte_size"] < 0:
            raise EvidenceError("artifact byte count is invalid")
        if entry.get("rights") != "private":
            raise EvidenceError("cache adapter accepts only explicitly private artifacts")
        seen.add(key)
    return entries


def verify_cache(cache: Path, entries: list[dict]) -> int:
    root = cache.resolve(strict=True)
    total = 0
    for entry in entries:
        path = root / entry["object_key"]
        for candidate in (path, *path.parents):
            if candidate == root:
                break
            if candidate.is_symlink() or candidate.is_junction():
                raise EvidenceError("artifact cache must not contain links or junctions")
        if not path.resolve().is_relative_to(root) or not path.is_file():
            raise EvidenceError("artifact is missing or escapes the cache")
        if path.stat().st_size != entry["byte_size"] or sha256_file(path) != entry["sha256"]:
            raise EvidenceError("artifact size or SHA-256 does not match the pinned inventory")
        total += entry["byte_size"]
    return total


def import_cache(
    manifest_path: Path, expected_sha256: str, cache: Path, destination: Path, acquired_at: str
) -> dict:
    raw = manifest_path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != expected_sha256:
        raise EvidenceError("artifact inventory does not match the expected SHA-256")
    try:
        datetime.date.fromisoformat(acquired_at)
        document = json.loads(raw)
    except (ValueError, UnicodeError) as error:
        raise EvidenceError("invalid acquisition date or inventory JSON") from error
    entries = inventory_entries(document)
    total = verify_cache(cache, entries)
    if destination.exists() or destination.is_symlink() or destination.is_junction():
        raise EvidenceError("import destination must not already exist")
    if any(p.is_symlink() or p.is_junction() for p in destination.absolute().parents):
        raise EvidenceError("import destination parents must not be links or junctions")
    # The acquisition date describes this preservation set, not the original witnesses.
    manifest = {
        "schemaVersion": 1,
        "classification": "private-reference",
        "publicationEligibility": "blocked",
        "acquiredAt": acquired_at,
        "purpose": "Preserve and recover the pinned private artifact inventory",
        "provenance": {
            "artifactManifest": "source-manifest.json",
            "artifactManifestSha256": digest,
            "adapterVersion": 1,
            "acquiredAtMeaning": "preservation-set assembly; original provenance is retained verbatim",
        },
        "rights": {"status": "private-reference", "publicationEligibility": "blocked"},
        "files": [
            {"name": "source-manifest.json", "bytes": len(raw), "sha256": digest},
            *[
                {"name": e["object_key"], "bytes": e["byte_size"], "sha256": e["sha256"]}
                for e in sorted(entries, key=lambda e: e["object_key"])
            ],
        ],
    }
    # Bind the identifier to all envelope metadata, including the pinned inventory.
    identity = hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()
    manifest["evidenceId"] = f"artifact-cache-{identity}"
    destination.mkdir(parents=True)
    (destination / "source-manifest.json").write_bytes(raw)
    for entry in entries:
        target = destination / entry["object_key"]
        target.parent.mkdir(parents=True, exist_ok=True)
        with (cache / entry["object_key"]).open("rb") as source, target.open("xb") as output:
            shutil.copyfileobj(source, output, length=1024 * 1024)
    (destination / "manifest.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    validate_bundle(destination)
    return {"status": "imported", "artifactCount": len(entries), "artifactBytes": total}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--expected-sha256", required=True)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--destination", required=True, type=Path)
    parser.add_argument("--acquired-at", required=True)
    args = parser.parse_args()
    try:
        result = import_cache(
            args.manifest, args.expected_sha256, args.cache, args.destination, args.acquired_at
        )
    except (EvidenceError, OSError) as error:
        # Do not print private paths or source metadata from filesystem exceptions.
        print(f"Private cache import failed ({type(error).__name__}); retain the source.")
        return 1
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
