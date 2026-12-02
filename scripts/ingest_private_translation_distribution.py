"""Ingest a private translation package for local reading."""

import argparse
import hashlib
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import secrets
import stat
import sys

CONTRACT = "private-translation-v1"
CONTENT_FILES = {"source.txt", "units.jsonl"}
MANIFEST_KEYS = {
    "contract", "visibility", "publicationEligible", "title",
    "sourceLanguage", "targetLanguage", "unitCount", "files",
}
UNIT_KEYS = {
    "id", "ordinal", "sourceStart", "sourceEnd",
    "source", "english", "uncertainties", "review",
}
REVIEW = {
    "sourceFidelity": "machine-reviewed",
    "englishAccuracy": "machine-reviewed",
    "human": "unreviewed",
}
SCRIPT_DIRECTIONS = {"arab": "rtl", "hebr": "rtl", "thaa": "rtl", "cyrl": "ltr", "latn": "ltr"}
LANGUAGE_DIRECTIONS = {"ar": "rtl", "dv": "rtl", "en": "ltr", "fa": "rtl", "he": "rtl", "ur": "rtl"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def read_json(data, label):
    def unique_keys(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, f"{label}: duplicate JSON key")
            result[key] = value
        return result

    def reject_nonfinite(_constant):
        raise ValueError(f"{label}: non-finite JSON number")

    try:
        return json.loads(
            data.decode("utf-8"),
            object_pairs_hook=unique_keys,
            parse_constant=reject_nonfinite,
        )
    except (UnicodeDecodeError, json.JSONDecodeError, RecursionError):
        raise ValueError(f"{label}: expected a UTF-8 JSON value") from None


def exact_keys(value, keys, label):
    require(isinstance(value, dict) and value.keys() == keys,
            f"{label}: missing or unexpected fields")


def utf8_text(value, label, *, allow_blank=False):
    require(isinstance(value, str) and (allow_blank or value.strip()),
            f"{label}: expected text")
    try:
        return value.encode("utf-8")
    except UnicodeEncodeError:
        raise ValueError(f"{label}: invalid Unicode text") from None


def is_direct(path, kind):
    info = path.lstat()
    reparse = getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    hard_linked = stat.S_ISREG(info.st_mode) and info.st_nlink != 1
    return not reparse and not hard_linked and kind(info.st_mode)


def read_package(package, original_source=None):
    """Verify the complete package and build Sabiqah's ordered local reader data."""
    require(is_direct(package, stat.S_ISDIR), "Expected a regular package directory")
    paths = {entry.name: entry for entry in package.iterdir()}
    require(paths.keys() == CONTENT_FILES | {"manifest.json"},
            "Package must contain exactly manifest.json, source.txt, and units.jsonl")
    for name, path in paths.items():
        require(is_direct(path, stat.S_ISREG), f"{name}: expected a regular file")

    raw_manifest = paths["manifest.json"].read_bytes()
    manifest = read_json(raw_manifest, "Manifest")
    exact_keys(manifest, MANIFEST_KEYS, "Manifest")
    require(
        manifest["contract"] == CONTRACT
        and manifest["visibility"] == "private"
        and manifest["publicationEligible"] is False,
        "Manifest must declare the private translation contract and block publication",
    )
    utf8_text(manifest["title"], "Title")
    language = manifest["sourceLanguage"]
    require(isinstance(language, str) and re.fullmatch(r"[a-z]{2,8}(?:-[a-z0-9]{1,8})*", language)
            and manifest["targetLanguage"] == "en", "Invalid language fields")
    require(type(manifest["unitCount"]) is int and manifest["unitCount"] > 0,
            "Invalid unit count")

    files = manifest["files"]
    exact_keys(files, CONTENT_FILES, "Manifest file list")
    contents = {}
    for filename in sorted(CONTENT_FILES):
        metadata = files[filename]
        exact_keys(metadata, {"bytes", "sha256"}, filename)
        raw_file = paths[filename].read_bytes()
        require(
            type(metadata["bytes"]) is int and metadata["bytes"] == len(raw_file)
            and metadata["sha256"] == sha256(raw_file),
            f"{filename}: byte count or SHA-256 mismatch",
        )
        contents[filename] = raw_file

    original = contents["source.txt"]
    if original_source is not None:
        require(original_source.is_file(), "Expected the supplied original to be a regular file")
        require(original_source.read_bytes() == original,
                "Package source differs from the supplied original")
    raw_units = contents["units.jsonl"]
    require(raw_units.endswith(b"\n"), "Unit stream must end with LF")
    # Split only on LF so unicode separators and escaped text are preserved.
    lines = raw_units[:-1].split(b"\n")
    require(len(lines) == manifest["unitCount"], "Unit count mismatch")

    units = []
    cursor = 0
    for ordinal, line in enumerate(lines, 1):
        label = f"Unit {ordinal}"
        unit = read_json(line, label)
        exact_keys(unit, UNIT_KEYS, label)
        require(
            unit["id"] == f"unit-{ordinal:06d}"
            and type(unit["ordinal"]) is int and unit["ordinal"] == ordinal,
            f"{label}: invalid ID or order",
        )
        start, end = unit["sourceStart"], unit["sourceEnd"]
        require(
            type(start) is int and type(end) is int and start == cursor
            and start < end <= len(original),
            f"{label}: invalid or noncontiguous source span",
        )
        require(
            utf8_text(unit["source"], f"{label} source", allow_blank=True) == original[start:end],
            f"{label}: source differs from its original byte span",
        )
        utf8_text(unit["english"], f"{label} English")
        uncertainties = unit["uncertainties"]
        require(isinstance(uncertainties, list), f"{label}: expected an uncertainty list")
        for summary in uncertainties:
            utf8_text(summary, f"{label} uncertainty")
        require(unit["review"] == REVIEW, f"{label}: invalid review disclosure")
        units.append(unit)
        cursor = end
    require(cursor == len(original), "Source coverage is incomplete")

    receipt = {
        "contract": CONTRACT,
        "visibility": "private",
        "publicationEligible": False,
        "title": manifest["title"],
        "sourceLanguage": language,
        "targetLanguage": "en",
        "manifestSha256": sha256(raw_manifest),
        "files": files,
        "originalSourceVerified": original_source is not None,
        "unitCount": len(units),
        "sourceBytesCovered": cursor,
        "unitsWithUncertainties": sum(bool(unit["uncertainties"]) for unit in units),
        "uncertaintyCount": sum(len(unit["uncertainties"]) for unit in units),
        "declaredReviewCounts": {
            "sourceFidelity": {"machine-reviewed": len(units)},
            "englishAccuracy": {"machine-reviewed": len(units)},
            "human": {"unreviewed": len(units)},
        },
    }
    return {"format": "sabiqah-private-reader-v1", "intake": receipt, "units": units}


def reading_direction(tag):
    language, _, rest = tag.partition("-")
    script = rest.partition("-")[0]
    if len(script) == 4 and script.isalpha():
        return SCRIPT_DIRECTIONS.get(script, "auto")
    return LANGUAGE_DIRECTIONS.get(language, "auto")


def render_reader(reader):
    intake = reader["intake"]
    title = escape(intake["title"])
    language = intake["sourceLanguage"]
    direction = reading_direction(language)
    sections = []
    for unit in reader["units"]:
        source = escape(unit["source"])
        english = escape(unit["english"])
        notes = ""
        if unit["uncertainties"]:
            items = "".join(f"<li>{escape(note)}</li>" for note in unit["uncertainties"])
            notes = f"<details><summary>Translation uncertainties</summary><ul>{items}</ul></details>"
        sections.append(f"""
<section id="{unit["id"]}" aria-label="Unit {unit["ordinal"]}">
  <div class="pair">
    <div class="text" lang="{language}" dir="{direction}">{source}</div>
    <div class="text" lang="en" dir="ltr">{english}</div>
  </div>
  {notes}
</section>""")

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | Sabiqah</title>
<style>
  body {{ margin: auto; max-width: 76rem; padding: 1.5rem; color: #231e17;
          background: #faf7f0; font: 1rem/1.65 system-ui, sans-serif; }}
  h1 {{ margin-bottom: .5rem; line-height: 1.2; overflow-wrap: anywhere; }}
  .status {{ color: #524938; }}
  section {{ border-top: 1px solid #bfb5a2; padding: 1rem 0; }}
  .pair {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem; }}
  .text {{ white-space: pre-wrap; overflow-wrap: anywhere; }}
  details {{ margin-top: .75rem; overflow-wrap: anywhere; }}
  @media (max-width: 42rem) {{ .pair {{ grid-template-columns: 1fr; gap: .75rem; }} }}
</style>
</head>
<body>
<main>
<h1 dir="auto">{title}</h1>
<p class="status">Private working translation. The package declares machine review
 of source fidelity and English accuracy and lists human scholarly review as unreviewed.</p>
{"".join(sections)}
</main>
</body>
</html>""".encode("utf-8")


def serve_reader(reader):
    page = render_reader(reader)
    route = f"/reader/{secrets.token_urlsafe(24)}"

    class ReaderHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != route or self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; "
                "form-action 'none'; frame-ancestors 'none'",
            )
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, _format, *_args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), ReaderHandler) as server:
        print(f"http://127.0.0.1:{server.server_port}{route}", file=sys.stderr, flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path, help="directory with a private translation package")
    parser.add_argument("--source", type=Path, help="verify against the original UTF-8 source file")
    parser.add_argument("--reader-data", action="store_true", help="emit private reader JSON instead of the receipt")
    parser.add_argument("--serve", action="store_true", help="open a read-only reader on 127.0.0.1")
    args = parser.parse_args()
    try:
        reader = read_package(args.package, args.source)
        print(json.dumps(reader if args.reader_data else reader["intake"]), flush=True)
        if args.serve:
            serve_reader(reader)
        return 0
    except (OSError, ValueError) as error:
        print(f"Private translation intake failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
