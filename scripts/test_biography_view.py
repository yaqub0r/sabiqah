import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from prepare_biography_view import verify_binding

class NativeBiographyBindingTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.native = Path(temp.name) / "native"
        self.view = Path(temp.name) / "view"
        self.native.mkdir()
        self.view.mkdir()
        self.source = {"repository": "https://github.com/owner/book", "commit": "123", "id": "release",
                       "manifestSha256": "456", "releaseTag": "latest"}
        files = [{"path": "exclusions.json", "sha256": "approved"}]
        raw = json.dumps({"corpusId": "corpus", "distribution": self.source, "files": files}).encode()
        (self.native / "manifest.json").write_bytes(raw)
        self.m = {"corpusManifestSha256": hashlib.sha256(raw).hexdigest(), "corpusId": "corpus",
                  "sections": [], "itemGroups": [], "resources": {"exclusions": "approved"},
                  "source": {"repository": "owner/book", "commit": "123", "releaseId": "release",
                             "manifestSha256": "456", "release": "https://github.com/owner/book/releases/tag/latest"}}

    def verify(self, errors=None, captured=None):
        (self.view / "manifest.json").write_text(json.dumps(self.m), encoding="utf-8")
        with patch("prepare_biography_view.validate", return_value=errors or []) as eligibility:
            result = verify_binding(self.native, self.view, captured or hashlib.sha256((self.view / 'manifest.json').read_bytes()).hexdigest())
        eligibility.assert_called_once_with(self.native)
        return result

    def test_requires_original_public_eligibility(self):
        self.assertEqual(self.verify(), self.m["corpusManifestSha256"])
        with self.assertRaisesRegex(ValueError, "eligibility"):
            self.verify(["private evidence or contradictory cohort"])

    def test_rejects_replaced_exclusions_or_rebound_overlay(self):
        self.m["resources"]["exclusions"] = "different"
        with self.assertRaisesRegex(ValueError, "Unverified biography resource"):
            self.verify()
        self.m["corpusId"] = "another"
        with self.assertRaisesRegex(ValueError, "manifest binding"):
            self.verify()

    def test_rejects_manifest_replaced_after_capture(self):
        with self.assertRaisesRegex(ValueError, 'changed after capture'):
            self.verify(captured='0' * 64)

    def test_rejects_unbound_canonical_release(self):
        self.m["source"]["commit"] = "repointed"
        with self.assertRaisesRegex(ValueError, "Canonical distribution"):
            self.verify()
