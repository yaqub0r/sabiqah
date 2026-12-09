from __future__ import annotations

import contextlib
import hashlib
import io
import json
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

import import_artifact_cache as adapter
import preserve_private_evidence as preservation
import restore_private_evidence as recovery
from test_preserve_private_evidence import FakeR2, make_bundle


def fixture(root: Path) -> tuple[Path, Path, str]:
    cache = root / "original"
    cache.mkdir()
    entries = []
    for data in (b"synthetic private source\n", b"synthetic derived text\n"):
        digest = hashlib.sha256(data).hexdigest()
        key = f"sha256/{digest[:2]}/{digest}"
        target = cache / key
        target.parent.mkdir(parents=True)
        target.write_bytes(data)
        entries.append({"sha256": digest, "byte_size": len(data), "object_key": key, "rights": "private"})
    manifest = root / "inventory.json"
    manifest.write_text(json.dumps({"artifacts": entries}), encoding="utf-8")
    return cache, manifest, preservation.sha256_file(manifest)


class ArtifactRecoveryTests(unittest.TestCase):
    def round_trip(self, root: Path):
        cache, manifest, pin = fixture(root)
        stage = root / "imported"
        adapter.import_cache(manifest, pin, cache, stage, "2026-12-09")
        client = FakeR2()
        receipt = preservation.preserve(stage, "example", dry_run=False, client=client, runtime_directory=root / "runtime")
        receipt_path = root / "receipt.json"
        receipt_path.write_text(json.dumps(receipt), encoding="utf-8")
        return cache, manifest, stage, client, receipt, receipt_path

    def test_import_preserve_restore_without_original_or_local_archive(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            cache, manifest, stage, client, receipt, receipt_path = self.round_trip(root)
            original = {p.relative_to(cache).as_posix(): p.read_bytes() for p in cache.rglob("*") if p.is_file()}
            cache.rename(root / "retained-original")
            stage.rename(root / "retained-import")
            (root / "runtime").rename(root / "retained-runtime")
            result = recovery.restore(receipt_path, root / "restore", client=client)
            self.assertEqual(result["artifactCount"], 2)
            self.assertEqual(result["localSourceDisposition"], "retain")
            self.assertEqual((root / "restore/source-manifest.json").read_bytes(), manifest.read_bytes())
            for name, data in original.items():
                self.assertEqual((root / "restore" / name).read_bytes(), data)
                self.assertEqual((root / "retained-original" / name).read_bytes(), data)

    def test_import_only_selects_pinned_members_and_is_deterministic(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            cache, manifest, pin = fixture(root)
            (cache / "unrelated.bin").write_bytes(b"retain but do not import")
            for name in ("a", "b"):
                adapter.import_cache(manifest, pin, cache, root / name, "2026-12-09")
            self.assertEqual((root / "a/manifest.json").read_bytes(), (root / "b/manifest.json").read_bytes())
            self.assertFalse((root / "a/unrelated.bin").exists())
            self.assertTrue((cache / "unrelated.bin").exists())

    def test_pin_mismatch_does_not_create_import(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            cache, manifest, _ = fixture(root)
            with self.assertRaises(preservation.EvidenceError):
                adapter.import_cache(manifest, "0" * 64, cache, root / "stage", "2026-12-09")
            self.assertFalse((root / "stage").exists())

    def test_inventory_rejects_unsafe_ambiguous_or_duplicate_entries(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, manifest, _ = fixture(root)
            valid = json.loads(manifest.read_text())["artifacts"]
            for field, value in [("object_key", "../outside"), ("byte_size", True), ("rights", "public"), ("sha256", "bad")]:
                with self.subTest(field=field):
                    entry = {**valid[0], field: value}
                    with self.assertRaises(preservation.EvidenceError):
                        adapter.inventory_entries({"artifacts": [entry]})
            with self.assertRaises(preservation.EvidenceError):
                adapter.inventory_entries({"artifacts": [valid[0], valid[0]]})

    def test_import_refuses_missing_corrupt_and_linked_cache(self):
        for mode in ("missing", "corrupt", "junction"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                cache, manifest, pin = fixture(root)
                entry = json.loads(manifest.read_text())["artifacts"][0]
                source = cache / entry["object_key"]
                if mode == "missing":
                    source.unlink()
                elif mode == "corrupt":
                    source.write_bytes(b"x" * entry["byte_size"])
                with patch.object(Path, "is_junction", return_value=mode == "junction"):
                    with self.assertRaises(preservation.EvidenceError):
                        adapter.import_cache(manifest, pin, cache, root / "stage", "2026-12-09")
                self.assertFalse((root / "stage").exists())

    def test_packaging_refuses_bytes_changed_after_validation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = make_bundle(root)
            bundle = preservation.validate_bundle(source)
            (source / "page-01.txt").write_bytes(b"changed after validation")
            with self.assertRaisesRegex(preservation.EvidenceError, "source changed"):
                preservation.build_deterministic_archive(bundle, root / "archive.zip")

    def test_preserves_preexisting_archive_encoding(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = make_bundle(root)
            bundle = preservation.validate_bundle(source)
            original = root / "original.zip"
            with zipfile.ZipFile(original, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
                for path in sorted(source.iterdir()):
                    info = zipfile.ZipInfo(path.name, preservation.ZIP_TIMESTAMP)
                    info.create_system = 3
                    info.external_attr = 0o100600 << 16
                    info.compress_type = zipfile.ZIP_DEFLATED
                    archive.writestr(info, path.read_bytes(), compresslevel=9)
            preservation.build_deterministic_archive(bundle, root / "new.zip")
            self.assertEqual(original.read_bytes(), (root / "new.zip").read_bytes())

    def test_restore_refuses_existing_destination_and_wrong_bucket_before_network(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, _, _, client, receipt, receipt_path = self.round_trip(root)
            destination = root / "existing"
            destination.mkdir()
            (destination / "keep.txt").write_text("keep", encoding="utf-8")
            with patch.object(client, "get", side_effect=AssertionError("must not download")):
                with self.assertRaises(preservation.EvidenceError):
                    recovery.restore(receipt_path, destination, client=client)
                receipt["bucket"] = "production"
                receipt_path.write_text(json.dumps(receipt), encoding="utf-8")
                with self.assertRaises(preservation.EvidenceError):
                    recovery.restore(receipt_path, root / "new", client=client)
            self.assertEqual((destination / "keep.txt").read_text(), "keep")

    def test_restore_rejects_remote_corruption_and_missing_objects(self):
        for mode in ("corrupt", "missing"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                _, _, _, client, receipt, receipt_path = self.round_trip(root)
                if mode == "corrupt":
                    client.objects[receipt["objectKey"]] = b"corrupt"
                    expected = preservation.EvidenceError
                else:
                    client.objects.clear()
                    expected = KeyError
                with self.assertRaises(expected):
                    recovery.restore(receipt_path, root / "restore", client=client)
                self.assertFalse((root / "restore").exists())
                self.assertFalse((root / "restore.restore-receipt.json").exists())

    def test_restore_rejects_unsafe_archive_members_even_with_matching_archive_digest(self):
        for name in ("../escape", "/absolute", "C:/escape", "dir/../escape", "dir//alias", "a:stream", "CON", "foo.", "dir\\escape"):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                _, _, _, client, receipt, receipt_path = self.round_trip(root)
                archive = root / "hostile.zip"
                with zipfile.ZipFile(archive, "w") as output:
                    output.writestr(name, b"unsafe")
                receipt["archiveSha256"] = preservation.sha256_file(archive)
                receipt["archiveBytes"] = archive.stat().st_size
                client.objects[receipt["objectKey"]] = archive.read_bytes()
                receipt_path.write_text(json.dumps(receipt), encoding="utf-8")
                with self.assertRaises(preservation.EvidenceError):
                    recovery.restore(receipt_path, root / "restore", client=client)
                self.assertFalse((root / "restore").exists())

    def test_aws_errors_do_not_expose_private_diagnostics(self):
        def runner(*args, **kwargs):
            return subprocess.CompletedProcess(args[0], 1, "", "private-object-key private-endpoint secret")
        client = preservation.R2Client("0" * 32, runner=runner)
        with self.assertRaises(preservation.EvidenceError) as error:
            client.head("private-object-key")
        self.assertNotIn("private-object-key", str(error.exception))
        self.assertNotIn("secret", str(error.exception))

    def test_restore_checks_each_member_even_when_zip_digest_matches(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, _, _, client, receipt, receipt_path = self.round_trip(root)
            before = io.BytesIO(client.objects[receipt["objectKey"]])
            changed = io.BytesIO()
            with zipfile.ZipFile(before) as source, zipfile.ZipFile(changed, "w") as output:
                for member in source.infolist():
                    data = source.read(member)
                    if member.filename.startswith("sha256/"):
                        data = b"x" * len(data)
                    output.writestr(member, data)
            client.objects[receipt["objectKey"]] = changed.getvalue()
            receipt["archiveSha256"] = hashlib.sha256(changed.getvalue()).hexdigest()
            receipt["archiveBytes"] = len(changed.getvalue())
            receipt_path.write_text(json.dumps(receipt), encoding="utf-8")
            with self.assertRaisesRegex(preservation.EvidenceError, "SHA-256 mismatch"):
                recovery.restore(receipt_path, root / "restore", client=client)
            self.assertFalse((root / "restore").exists())

    def test_restore_rejects_links_and_case_aliases(self):
        for mode in ("link", "duplicate"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                _, _, _, client, receipt, receipt_path = self.round_trip(root)
                changed = io.BytesIO()
                with zipfile.ZipFile(changed, "w") as output:
                    info = zipfile.ZipInfo("file.txt")
                    info.create_system = 3
                    info.external_attr = (0o120777 if mode == "link" else 0o100600) << 16
                    output.writestr(info, b"synthetic")
                    if mode == "duplicate":
                        output.writestr("FILE.TXT", b"synthetic")
                client.objects[receipt["objectKey"]] = changed.getvalue()
                receipt["archiveSha256"] = hashlib.sha256(changed.getvalue()).hexdigest()
                receipt["archiveBytes"] = len(changed.getvalue())
                receipt_path.write_text(json.dumps(receipt), encoding="utf-8")
                with self.assertRaisesRegex(preservation.EvidenceError, "duplicate, link"):
                    recovery.restore(receipt_path, root / "restore", client=client)
                self.assertFalse((root / "restore").exists())

    def test_preserve_cli_redacts_storage_locators(self):
        with patch.object(preservation, "parse_arguments") as arguments, patch.object(preservation, "preserve") as preserve:
            arguments.return_value = type("Args", (), {"source": Path("unused"), "collection": "example", "dry_run": False, "account_id": "0" * 32})()
            preserve.return_value = {"status": "uploaded", "bucket": "private-bucket", "objectKey": "private-key"}
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                self.assertEqual(preservation.main(), 0)
            self.assertNotIn("private-key", output.getvalue())
            self.assertNotIn("private-bucket", output.getvalue())


if __name__ == "__main__":
    unittest.main()
