#!/usr/bin/env python3
"""Project a verified public Al-Isabah corpus into a cohort-preserving book view."""
import argparse
import hashlib
import json
import re
from pathlib import Path
import shutil

from validate_public_corpus import validate

def digest(data):
    return hashlib.sha256(data).hexdigest()

def load(path):
    return json.loads(path.read_bytes())

def write(path, value):
    data = (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return digest(data)

def prepare(root, output):
    if output.exists() and any(output.iterdir()):
        raise ValueError("Use an empty output directory")
    problems = validate(root)
    if problems:
        raise ValueError("Corpus eligibility or integrity failed: " + "; ".join(problems[:3]))
    native = load(root / "manifest.json")
    summary = load(root / "summary.json")
    corpus = summary["corpus"]
    if native["schemaVersion"] != "5.0.0" or corpus["id"] != native["corpusId"]:
        raise ValueError("A verified cohort-aware public corpus is required")
    original = digest((root / "manifest.json").read_bytes())
    edition = "biography-" + original
    source = native["distribution"]
    repository = source["repository"]
    if repository != "https://github.com/yaqub0r/al-isabah":
        raise ValueError("Unexpected canonical book repository")
    output.mkdir(parents=True, exist_ok=True)
    resources = {}
    for name in ["summary", "index", "exclusions"]:
        relative = name + ".json"
        shutil.copyfile(root / relative, output / relative)
        resources[name] = digest((output / relative).read_bytes())
        if resources[name] != next(row['sha256'] for row in native['files'] if row['path'] == relative):
            raise ValueError('Resource changed after validation')
    hashes = {row["path"]: row["sha256"] for row in native["files"]}
    sections = []
    (output / "sections").mkdir()
    grouped = {}
    for path in sorted((root / "sections").glob("*.json")):
        section = load(path)
        relative = "sections/" + path.name
        shutil.copyfile(path, output / relative)
        sections.append({"id": section["id"], "title": f"Volume {section['volume']} · {section['label']}",
                         "count": len(section["items"]), "sha256": hashes[relative]})
        for item in section["items"]:
            key = item["id"]
            group = digest(key.encode())[:2]
            raw = (root / "items" / (key + ".json")).read_bytes()
            if digest(raw) != hashes["items/" + key + ".json"] or json.loads(raw) != item:
                raise ValueError("Item differs from the verified corpus or its section")
            grouped.setdefault(group, {})[key] = raw.decode()
    groups = [{"id": key, "sha256": write(output / "item-groups" / (key + ".json"), grouped[key])}
              for key in sorted(grouped)]
    release = repository + "/releases/tag/" + source["releaseTag"]
    manifest = {
        "formatVersion": "1.1.0", "profile": "review-corpus-5.0.0",
        "book": "al-isabah", "edition": edition, "view": "biography", "origin": "consumer-projection",
        "corpusId": corpus["id"], "corpusManifestSha256": original,
        "title": summary["work"]["titleEn"], "arabicTitle": summary["work"]["titleAr"],
        "source": {"repository": "yaqub0r/al-isabah", "commit": source["commit"], "manifestSha256": source["manifestSha256"],
                   "release": release, "releaseId": source["id"]},
        "category": "Biographies", "introduction": "Public working translation with bilingual passages and review evidence.",
        "scope": f"{summary['counts']['entries']} biographies and {summary['counts']['passages']} contextual passages.",
        "review": "Human scholarly review is ongoing. Canonical promotion is blocked.",
        "sourceNote": "Each record identifies its own source and rights cohort.",
        "attribution": "Consult each record for its Arabic source, English attribution and rights matrix.",
        "about": [{"id": "source", "title": "Sources and reuse", "paragraphs": [
                  "This retained public corpus combines independently attributed source cohorts."],
                  "items": [], "links": [{"label": "Canonical public distribution", "url": release}]}],
        "resources": resources, "itemGroups": groups, "sections": sections}
    checksum = write(output / "manifest.json", manifest)
    return {"classification": "approved-for-publication", "book": manifest["book"], "edition": edition,
            "manifestSha256": checksum, "repository": manifest["source"]["repository"], "sourceCommit": source["commit"],
            "corpusManifestSha256": original, "corpusId": corpus["id"]}

def verify_binding(root, candidate, expected_view_digest):
    """Verify all candidate representations against the eligible, immutable native corpus."""
    view_bytes = (candidate / "manifest.json").read_bytes()
    if digest(view_bytes) != expected_view_digest:
        raise ValueError("View manifest changed after capture")
    view = json.loads(view_bytes)
    native_bytes = (root / "manifest.json").read_bytes()
    native = json.loads(native_bytes)
    native_digest = digest(native_bytes)
    if native_digest != view["corpusManifestSha256"] or native["corpusId"] != view["corpusId"]:
        raise ValueError("Native corpus manifest binding mismatch")
    problems = validate(root)
    if (root / "manifest.json").read_bytes() != native_bytes:
        raise ValueError("Native manifest changed during verification")
    if problems:
        raise ValueError("Native eligibility and integrity failed: " + "; ".join(problems[:3]))
    expected = {record["path"]: record["sha256"] for record in native["files"]}
    for name, value in view["resources"].items():
        if expected[name + ".json"] != value:
            raise ValueError("Unverified biography resource: " + name)
    if {k: v for k,v in expected.items() if k.startswith("sections/")} != {
        "sections/" + s["id"] + ".json": s["sha256"] for s in view["sections"]
    }:
        raise ValueError("Section inventory differs from native corpus")
    source = native["distribution"]
    if (view["source"]["manifestSha256"], view["source"]["commit"], view["source"]["releaseId"],
            "https://github.com/" + view["source"]["repository"], view["source"]["release"]) != (
            source["manifestSha256"], source["commit"], source["id"], source["repository"],
            source["repository"] + "/releases/tag/" + source["releaseTag"]):
        raise ValueError("Canonical distribution binding mismatch")
    original_items = {k:v for k,v in expected.items() if k.startswith("items/")}
    for group in view["itemGroups"]:
        if not re.fullmatch("[0-9a-f]{2}", group["id"]):
            raise ValueError("Invalid biography group ID")
        body = (candidate / "item-groups" / (group["id"] + ".json")).read_bytes()
        if digest(body) != group["sha256"]:
            raise ValueError("Item group changed during validation")
        for item_id, text in json.loads(body).items():
            if digest(text.encode()) != original_items.pop("items/" + item_id + ".json", None):
                raise ValueError("Item bytes differ from original approval identity")
    if original_items:
        raise ValueError("Missing original native corpus items")
    return native_digest

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--verify-binding", action="store_true", help="Verify an existing view package against the eligible native corpus")
    parser.add_argument("--manifest-sha256", help="Exact view manifest captured by the importer")
    args = parser.parse_args()
    if args.verify_binding:
        print(verify_binding(args.root.resolve(), args.output.resolve(), args.manifest_sha256))
    else:
        print(json.dumps(prepare(args.root.resolve(), args.output.resolve()), indent=2))
