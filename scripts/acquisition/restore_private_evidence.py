#!/usr/bin/env python3
"""Download a private evidence bundle and verify a fresh restore using its receipt."""

from __future__ import annotations

import argparse
import json
import re
import shutil
import stat
import tempfile
import zipfile
from pathlib import Path

from import_artifact_cache import inventory_entries, verify_cache
from preserve_private_evidence import (
    BUCKET, PREFIX, COLLECTION_PATTERN, EVIDENCE_ID_PATTERN, EvidenceError,
    R2Client, _safe_relative_path, sha256_file, validate_bundle,
)


def restore(
    receipt_path: Path, destination: Path, *, account_id: str | None = None,
    client: R2Client | None = None,
) -> dict:
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    if not isinstance(receipt, dict) or receipt.get("bucket") != BUCKET:
        raise EvidenceError("restore receipt must identify the private development bucket")
    evidence_id = receipt.get("evidenceId", "")
    key = receipt.get("objectKey", "")
    parts = key.split("/") if isinstance(key, str) else []
    if (
        not isinstance(evidence_id, str) or not EVIDENCE_ID_PATTERN.fullmatch(evidence_id)
        or len(parts) != 4 or parts[0] != PREFIX
        or not COLLECTION_PATTERN.fullmatch(parts[1])
        or parts[2:] != [evidence_id, f"{evidence_id}.zip"]
        or receipt.get("verification") != "round-trip-sha256"
        or not isinstance(receipt.get("archiveSha256"), str)
        or not re.fullmatch(r"[a-f0-9]{64}", receipt["archiveSha256"])
        or type(receipt.get("archiveBytes")) is not int or receipt["archiveBytes"] <= 0
    ):
        raise EvidenceError("restore receipt has an invalid key or verification pin")
    if destination.exists() or destination.is_symlink() or destination.is_junction():
        raise EvidenceError("restore destination must not already exist")
    if any(p.is_symlink() or p.is_junction() for p in destination.absolute().parents):
        raise EvidenceError("restore destination parents must not be links or junctions")
    result_path = destination.with_name(destination.name + ".restore-receipt.json")
    if result_path.exists() or result_path.is_symlink():
        raise EvidenceError("restore receipt destination must not already exist")
    if client is None:
        if account_id is None:
            raise EvidenceError("restore requires an account ID")
        client = R2Client(account_id)
    destination.parent.mkdir(parents=True, exist_ok=True)
    # A new download is mandatory: no local archive/source fallback is possible.
    with tempfile.TemporaryDirectory(prefix="evidence-restore-", dir=destination.parent) as work:
        download = Path(work) / "download.zip"
        client.get(key, download)
        if (
            download.stat().st_size != receipt["archiveBytes"]
            or sha256_file(download) != receipt["archiveSha256"]
        ):
            raise EvidenceError("download does not match the preserved archive receipt")
        stage = Path(work) / "verified"
        stage.mkdir()
        with zipfile.ZipFile(download) as archive:
            seen: set[str] = set()
            for member in archive.infolist():
                name = member.filename
                relative = Path("manifest.json") if name == "manifest.json" else _safe_relative_path(name)
                mode = member.external_attr >> 16
                if (
                    name.casefold() in seen or member.is_dir()
                    or stat.S_IFMT(mode) not in (0, stat.S_IFREG)
                ):
                    raise EvidenceError("archive contains duplicate, link, or non-file members")
                seen.add(name.casefold())
                target = stage.joinpath(*relative.parts)
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(member) as source, target.open("xb") as output:
                    shutil.copyfileobj(source, output, length=1024 * 1024)
        bundle = validate_bundle(stage)
        if bundle.evidence_id != evidence_id or len(bundle.files) != receipt.get("fileCount"):
            raise EvidenceError("restored bundle identity or file count differs from receipt")
        result = {
            "status": "restored-and-verified", "fileCount": len(bundle.files),
            "archiveSha256": receipt["archiveSha256"],
            "verification": "fresh-download-and-every-member-sha256",
            "localSourceDisposition": "retain",
        }
        manifest = json.loads((stage / "manifest.json").read_text(encoding="utf-8"))
        provenance = manifest["provenance"]
        if "artifactManifest" in provenance:
            if provenance["artifactManifest"] != "source-manifest.json":
                raise EvidenceError("unexpected artifact inventory path")
            pinned = stage / "source-manifest.json"
            if sha256_file(pinned) != provenance.get("artifactManifestSha256"):
                raise EvidenceError("restored artifact inventory differs from its pin")
            entries = inventory_entries(json.loads(pinned.read_bytes()))
            expected = {e["object_key"] for e in entries} | {"source-manifest.json"}
            if {p.relative_to(stage).as_posix() for p in bundle.files} != expected:
                raise EvidenceError("restored artifact inventory does not match bundle members")
            result["artifactBytes"] = verify_cache(stage, entries)
            result["artifactCount"] = len(entries)
            result["artifactManifestSha256"] = provenance["artifactManifestSha256"]
        # Exclusively create the final directory; never merge into or replace a cache.
        destination.mkdir()
        for child in stage.iterdir():
            child.rename(destination / child.name)
    with result_path.open("x", encoding="utf-8") as output:
        output.write(json.dumps(result, indent=2) + "\n")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--receipt", required=True, type=Path)
    parser.add_argument("--destination", required=True, type=Path)
    parser.add_argument("--account-id", required=True)
    args = parser.parse_args()
    try:
        result = restore(args.receipt, args.destination, account_id=args.account_id)
    except (EvidenceError, OSError, ValueError, zipfile.BadZipFile):
        print("Private restore failed; retain the source and preservation receipt.")
        return 1
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
