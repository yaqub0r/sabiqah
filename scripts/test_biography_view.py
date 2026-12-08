import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from prepare_biography_view import canonical_profile, digest, verify_binding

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
        self.m = {"origin": "consumer-projection", "corpusManifestSha256": hashlib.sha256(raw).hexdigest(), "corpusId": "corpus",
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

    def test_rejects_mislabeled_producer_provenance(self):
        self.m["origin"] = "book-declaration"
        with self.assertRaisesRegex(ValueError, "consumer-projection"):
            self.verify()

    def test_rejects_manifest_replaced_after_capture(self):
        with self.assertRaisesRegex(ValueError, 'changed after capture'):
            self.verify(captured='0' * 64)

    def test_rejects_unbound_canonical_release(self):
        self.m["source"]["commit"] = "repointed"
        with self.assertRaisesRegex(ValueError, "Canonical distribution"):
            self.verify()

class CanonicalSourceDeclarationTests(unittest.TestCase):
    def test_matches_the_book_profile_and_counts_only_canonical_entries(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "profiles").mkdir()
            (root / "compliance/publication").mkdir(parents=True)
            commit = "e" * 40
            src = {"repository":"https://github.com/yaqub0r/al-isabah", "commit":commit, "id":"edition",
                   "manifestSha256":"f"*64, "releaseTag":"v1", "rightsMatrix":{"id":"rights-v1"}}
            selection = {"book":"al-isabah", "view":"biography", "formatVersion":"1.1.0", "profile":"review-corpus-5.0.0"}
            schema = Path(__file__).resolve().parents[1] / "docs/book-views/v1.1/manifest.schema.json"
            profile = {**selection, "specification":"yaqub0r/sabiqah","bookRepository":"yaqub0r/al-isabah",
                       "schemaSha256":digest(schema.read_bytes()), "revision":"a"*40}
            profile_bytes = json.dumps(profile).encode()
            profile_path = root / "profiles/sabiqah-view-v1.json"
            profile_path.write_bytes(profile_bytes)
            source = {"repository":"yaqub0r/al-isabah", "commit":commit,"releaseId":"edition","manifestSha256":"f"*64,
                      "release":src["repository"]+"/releases/tag/v1"}
            receipt = {**selection, "schemaVersion":"1.0.0", "scope":"canonical-public-distribution",
                       "profileSha256":digest(profile_bytes), "source":source, "rightsMatrixId":"rights-v1",
                       "counts":{"entries":1,"machinePassed":1,"needsAttention":0,"humanReviewed":0}}
            binding = root / ("compliance/publication/sabiqah-view." + commit[:8] + ".json")
            binding.write_text(json.dumps(receipt), encoding="utf-8")
            expected = digest(binding.read_bytes())
            cohort = {"id":"canonical","upstream":{"distributionId":"edition"}}
            (root / "summary.json").write_text(json.dumps({"corpus":{"cohorts":[cohort]}}))
            row = {"kind":"entry","cohortId":"canonical","machineAssessment":"passed","humanReview":"unreviewed"}
            index = root / "index.json"
            index.write_text(json.dumps({"items":[row, {**row,"kind":"passage"}, {**row,"cohortId":"earlier"}]}))
            self.assertEqual(canonical_profile(root, {"distribution":src}, root, expected), selection)
            index.write_text(json.dumps({"items":[row, row]}))
            with self.assertRaisesRegex(ValueError,"entry scope"):
                canonical_profile(root, {"distribution":src}, root, expected)
            profile_path.write_text(json.dumps({**profile,"view":"hadith"}))
            with self.assertRaisesRegex(ValueError,"declaration"):
                canonical_profile(root, {"distribution":src}, root, expected)
