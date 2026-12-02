"""Check private intake using generated, non-scholarly fixtures."""

import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from ingest_private_translation_distribution import (
    CONTRACT, REVIEW, read_package, render_reader, sha256,
)


class PrivateTranslationIntakeTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.original_path = Path(temp.name) / "original.txt"
        self.package = Path(temp.name) / "package"
        self.package.mkdir()

        self.rows = []
        self.source = b""
        arabic = ["\ufeffفصل تجريبي\r\n\r\n", "نص للاختبار فقط.\n"]
        for ordinal, text in enumerate(arabic, 1):
            start = len(self.source)
            self.source += text.encode("utf-8")
            self.rows.append({
                "id": f"unit-{ordinal:06d}",
                "ordinal": ordinal,
                "sourceStart": start,
                "sourceEnd": len(self.source),
                "source": text,
                "english": "العربية — Sample <script>untrusted()</script> text.",
                "uncertainties": ["Hypothetical <image> reading."] if ordinal == 2 else [],
                "review": dict(REVIEW),
            })
        self.original_path.write_bytes(self.source)
        (self.package / "source.txt").write_bytes(self.source)
        self.write_package()

    def write_package(self, *, terminate_units=True, **overrides):
        units_file = self.package / "units.jsonl"
        units = "\n".join(json.dumps(row) for row in self.rows)
        if terminate_units:
            units += "\n"
        units_file.write_bytes(units.encode("utf-8"))
        files = {}
        for filename in ("source.txt", "units.jsonl"):
            data = (self.package / filename).read_bytes()
            files[filename] = {"bytes": len(data), "sha256": sha256(data)}

        manifest = {
            "contract": CONTRACT,
            "visibility": "private",
            "publicationEligible": False,
            "title": "Test and <example>",
            "sourceLanguage": "ar",
            "targetLanguage": "en",
            "unitCount": len(self.rows),
            "files": files,
        }
        manifest.update(overrides)
        (self.package / "manifest.json").write_bytes(json.dumps(manifest).encode("utf-8"))

    def test_ingests_ordered_text_and_reports_declared_review(self):
        reader = read_package(self.package, self.original_path)
        self.assertEqual(reader["format"], "sabiqah-private-reader-v1")
        self.assertEqual(reader["units"], self.rows)
        self.assertEqual("".join(unit["source"] for unit in reader["units"]).encode(), self.source)
        self.assertEqual(reader["intake"]["sourceBytesCovered"], len(self.source))
        self.assertEqual(reader["intake"]["unitCount"], 2)
        self.assertTrue(reader["intake"]["originalSourceVerified"])
        self.assertIs(reader["intake"]["publicationEligible"], False)
        self.assertEqual(reader["intake"]["declaredReviewCounts"]["human"], {"unreviewed": 2})
        self.assertEqual(reader["intake"]["unitsWithUncertainties"], 1)
        self.assertEqual(reader["intake"]["uncertaintyCount"], 1)
        self.assertEqual(
            reader["intake"]["manifestSha256"],
            sha256((self.package / "manifest.json").read_bytes()),
        )
        self.assertFalse(read_package(self.package)["intake"]["originalSourceVerified"])

    def test_rejects_mutated_content_even_with_the_same_length(self):
        units_file = self.package / "units.jsonl"
        units_file.write_bytes(units_file.read_bytes().replace(b"Sample", b"Change"))
        with self.assertRaisesRegex(ValueError, "SHA-256 mismatch"):
            read_package(self.package)

    def test_rejects_different_original(self):
        self.original_path.write_bytes(self.source.replace(b"\r\n", b"\n"))
        with self.assertRaisesRegex(ValueError, "differs from the supplied original"):
            read_package(self.package, self.original_path)

    def test_rejects_public_or_open_manifest(self):
        for change in [{"visibility": "public"}, {"publicationEligible": 0},
                       {"publicationEligible": True}, {"privateEvidence": []}]:
            with self.subTest(change=change):
                self.write_package(**change)
                with self.assertRaises(ValueError):
                    read_package(self.package)

    def test_rejects_unlisted_members(self):
        extra = self.package / "notes.txt"
        extra.write_text("Synthetic workflow notes.", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "contain exactly"):
            read_package(self.package)

    def test_rejects_linked_content(self):
        source_file = self.package / "source.txt"
        source_file.unlink()
        try:
            source_file.symlink_to(self.original_path)
        except OSError as error:
            self.skipTest(f"Filesystem symlinks unavailable: {error}")
        with self.assertRaisesRegex(ValueError, "expected a regular file"):
            read_package(self.package)

    def test_rejects_hard_linked_content(self):
        source_file = self.package / "source.txt"
        source_file.unlink()
        source_file.hardlink_to(self.original_path)
        with self.assertRaisesRegex(ValueError, "expected a regular file"):
            read_package(self.package)

    def test_rejects_duplicate_json_keys(self):
        manifest = self.package / "manifest.json"
        manifest.write_bytes(manifest.read_bytes().replace(b"{", b'{"visibility":"public",', 1))
        with self.assertRaisesRegex(ValueError, "duplicate JSON key"):
            read_package(self.package)

    def test_rejects_forged_coverage_or_review_after_rehash(self):
        original_rows = copy.deepcopy(self.rows)
        changes = [
            {"id": "unit-000009"},
            {"ordinal": True},
            {"sourceStart": 1},
            {"sourceEnd": self.rows[0]["sourceEnd"] - 1},
            {"sourceEnd": self.rows[0]["sourceEnd"] - 1, "source": self.rows[0]["source"][:-1]},
            {"source": "Unmatched replacement"},
            {"english": " "},
            {"english": "\ud800"},
            {"uncertainties": [1]},
            {"review": dict(REVIEW, human="reviewed")},
            {"review": dict(REVIEW, sourceFidelity="unreviewed")},
            {"witness": "synthetic private note"},
        ]
        for change in changes:
            with self.subTest(change=change):
                self.rows = copy.deepcopy(original_rows)
                self.rows[0].update(change)
                self.write_package()
                with self.assertRaises(ValueError):
                    read_package(self.package)

        self.rows = original_rows[:1]
        self.write_package()
        with self.assertRaisesRegex(ValueError, "coverage is incomplete"):
            read_package(self.package)

    def test_rejects_unterminated_unit_stream(self):
        self.write_package(terminate_units=False)
        with self.assertRaisesRegex(ValueError, "Unit stream must end with LF"):
            read_package(self.package)

    def test_cli_receipt_and_reader_projection(self):
        command = [
            sys.executable,
            str(Path(__file__).with_name("ingest_private_translation_distribution.py")),
            str(self.package),
            "--source", str(self.original_path),
        ]
        receipt = json.loads(subprocess.check_output(command, timeout=15))
        reader = json.loads(subprocess.check_output([*command, "--reader-data"], timeout=15))
        self.assertEqual(reader["intake"], receipt)
        self.assertEqual(reader["units"], self.rows)
        self.assertNotIn("units", receipt)

    def test_reader_renders_untrusted_text_inertly(self):
        rendered = render_reader(read_package(self.package)).decode()
        self.assertIn("<title>Test and &lt;example&gt; | Sabiqah</title>", rendered)
        self.assertIn('lang="ar" dir="rtl"', rendered)
        self.assertIn('lang="en" dir="ltr"', rendered)
        self.assertIn("العربية — Sample &lt;script&gt;untrusted()&lt;/script&gt;", rendered)
        self.assertIn("Hypothetical &lt;image&gt; reading.", rendered)
        self.assertNotIn("<script>", rendered)
        self.assertNotIn("<image>", rendered)
        self.assertLess(rendered.index('id="unit-000001"'), rendered.index('id="unit-000002"'))

    def test_reader_honors_known_source_directions_and_keeps_auto_fallback(self):
        directions = {"ar": "rtl", "az-arab": "rtl", "ar-latn": "ltr", "fil-ph": "auto"}
        for language, direction in directions.items():
            with self.subTest(language=language):
                self.write_package(sourceLanguage=language)
                rendered = render_reader(read_package(self.package)).decode()
                self.assertIn(f'lang="{language}" dir="{direction}"', rendered)


if __name__ == "__main__":
    unittest.main()
