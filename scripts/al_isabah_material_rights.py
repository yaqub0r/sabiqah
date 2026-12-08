"""Verify the public, book-owned additional terms for one immutable distribution."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

PINS = Path(__file__).resolve().parents[1] / "evidence/releases/al-isabah-material-rights.json"
SIDECAR = "material-rights.v1.json"
NOTICE = "NOTICE.md"
FILES = {SIDECAR: "materialRightsSha256", NOTICE: "noticeSha256"}
HISTORICAL_LICENSE = {"spdx": "CC-BY-NC-SA-4.0", "url": "https://creativecommons.org/licenses/by-nc-sa/4.0/"}
ENGLISH_LICENSE = {"spdx": "CC-BY-4.0", "url": "https://creativecommons.org/licenses/by/4.0/"}
ENGLISH_FIELDS = ["english", "title.english", "precedingMaterial[].english", "precedingMaterial[].heading.english"]


def pins() -> dict:
    return json.loads(PINS.read_bytes())


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def material_binding(
    directory: Path, release: dict, manifest: dict, archive_sha: str, manifest_sha: str,
    pin: dict | None,
) -> dict | None:
    assets = release.get("assets", [])
    companion = [asset for asset in assets if asset.get("name") in FILES]
    if pin is None:
        if companion:
            raise ValueError("A reviewed material-rights pin is required for companion assets")
        return None
    if release.get("immutable") is not True:
        raise ValueError("Material-rights companions require a locked public release")
    if len(companion) != 2 or {asset["name"] for asset in companion} != set(FILES):
        raise ValueError("Both unique material-rights and notice assets are required")
    commit = manifest["repository"]["commit"]
    if pin["archiveSha256"] != archive_sha or pin["distributionManifestSha256"] != manifest_sha:
        raise ValueError("Reviewed material rights belong to different distribution bytes")
    contents = {}
    for row in companion:
        name = row["name"]
        octets = (directory / name).read_bytes()
        expected = pin[FILES[name]]
        if len(octets) != row.get("size") or sha256(octets) != expected or row.get("digest") != "sha256:" + expected:
            raise ValueError("Material-rights companion differs from the reviewed release asset")
        contents[name] = octets
    terms = json.loads(contents[SIDECAR])
    expected_terms = {
        "medievalArabicWording": "public-domain",
        "projectOwnedEnglishTranslation": {
            "license": ENGLISH_LICENSE["spdx"], "url": ENGLISH_LICENSE["url"],
            "credit": "Al-Isabah project", "fields": ENGLISH_FIELDS,
            "sourceOrdinalRange": [1, manifest["counts"]["entries"]],
        },
        "thirdPartyEditorialAndDatabaseRights": "no additional grant",
        "upstreamTranscriptionNotice": manifest["authorities"][0]["license"],
    }
    expected = {
        "schemaVersion": "1.0", "releaseTag": release["tag_name"], "distributionId": manifest["distributionId"],
        "archiveSha256": archive_sha, "distributionManifestSha256": manifest_sha, "sourceCommit": commit,
        "predecessorCommit": pin["predecessorCommit"], "noticeSha256": pin["noticeSha256"],
        "materialTerms": expected_terms, "sourceAuthority": manifest["authorities"],
    }
    if terms != expected:
        raise ValueError("Unsupported material terms, source authority, or immutable release binding")
    return {"sourceCommit": commit, **pin}


def valid_cohort_grant(cohort: dict[str, Any], registry: dict) -> bool:
    upstream = cohort.get("upstream", {})
    if not isinstance(upstream, dict):
        return False
    tag = upstream.get("releaseTag", "")
    if not isinstance(tag, str):
        return False
    commit = tag.removeprefix("public-working-")
    pin = registry.get(commit)
    english = cohort.get("rights", {}).get("englishTranslation", {})
    arabic = cohort.get("rights", {}).get("arabicSource", {})
    if not isinstance(english, dict) or not isinstance(arabic, dict) or arabic.get("license") != HISTORICAL_LICENSE:
        return False
    if not pin:
        return english.get("license") == HISTORICAL_LICENSE
    return (
        tag == "public-working-" + commit and cohort.get("id") == "distribution:" + commit[:12]
        and upstream.get("distributionId") == "al-isabah-public-working-" + commit[:12]
        and upstream.get("assetSha256") == pin["archiveSha256"]
        and english == {"license": ENGLISH_LICENSE, "attribution": "Al-Isabah project"}
    )
