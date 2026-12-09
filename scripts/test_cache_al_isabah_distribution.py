from copy import deepcopy
from pathlib import Path
import tempfile
import unittest

from cache_al_isabah_distribution import input_key, receipt_matches, write_receipt


class IngestionReceiptTests(unittest.TestCase):
    def setUp(self):
        self.inputs = [
            "a" * 40, "2026-12-09",
            {"id": 1, "tag_name": "public-working-" + "b" * 40, "assets": [
                {"id": 2, "name": "bundle.zip", "size": 100, "digest": "sha256:" + "c" * 64, "download_count": 1}
            ]},
            {"object": {"sha": "b" * 40}},
            {"decision": "approved"},
            {"schemaVersion": "1.0.0", "corpusId": "test-corpus", "prefix": "public-corpora/al-isabah/test-corpus",
             "distributionId": "test-distribution", "distributionCommit": "b" * 40,
             "distributionManifestSha256": "d" * 64, "activatedAt": "2026-12-08T00:00:00Z",
             "rollback": {"previousCorpusId": "previous-corpus", "previousPrefix": "public-corpora/al-isabah/previous-corpus"}},
        ]

    def test_only_download_counts_and_json_key_order_are_ignored(self):
        key = input_key(*self.inputs)
        changed = deepcopy(self.inputs)
        changed[2]["assets"][0]["download_count"] = 999
        changed[5] = dict(reversed(list(changed[5].items())))
        self.assertEqual(key, input_key(*changed))

    def test_every_material_input_invalidates_the_receipt(self):
        mutations = [
            lambda values: values.__setitem__(0, "e" * 40),
            lambda values: values.__setitem__(1, "2026-12-10"),
            lambda values: values[2].__setitem__("draft", True),
            lambda values: values[2]["assets"][0].__setitem__("digest", "sha256:" + "f" * 64),
            lambda values: values[2]["assets"][0].__setitem__("id", 3),
            lambda values: values[2]["assets"][0].__setitem__("size", 101),
            lambda values: values[3]["object"].__setitem__("sha", "f" * 40),
            lambda values: values[4].__setitem__("decision", "blocked"),
            lambda values: values[5].__setitem__("activatedAt", "2026-12-09T00:00:00Z"),
            lambda values: values[5].__setitem__("distributionManifestSha256", "e" * 64),
            lambda values: values[5]["rollback"].__setitem__("strategy", "changed"),
        ]
        key = input_key(*self.inputs)
        for mutation in mutations:
            with self.subTest(mutation=mutations.index(mutation)):
                changed = deepcopy(self.inputs)
                mutation(changed)
                self.assertNotEqual(key, input_key(*changed))

    def test_missing_corrupt_changed_and_expired_receipts_take_full_path(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "receipt.json"
            key = input_key(*self.inputs)
            self.assertFalse(receipt_matches(path, key))
            path.write_text("invalid", encoding="utf-8")
            self.assertFalse(receipt_matches(path, key))
            write_receipt(path, key)
            self.assertTrue(receipt_matches(path, key))
            self.assertFalse(receipt_matches(path, "0" * 64))
            self.inputs[1] = "2026-12-10"
            self.assertFalse(receipt_matches(path, input_key(*self.inputs)))

    def test_invalid_or_unsafe_pointer_cannot_be_cached(self):
        for field, value in [("prefix", "private/other"), ("distributionCommit", "main"), ("schemaVersion", "2.0.0")]:
            with self.subTest(field=field):
                changed = deepcopy(self.inputs)
                changed[5][field] = value
                with self.assertRaises((ValueError, RuntimeError)):
                    input_key(*changed)

    def test_legacy_pointer_without_rollback_can_take_the_full_migration_path(self):
        self.inputs[5].pop("rollback")
        self.assertEqual(len(input_key(*self.inputs)), 64)


if __name__ == "__main__":
    unittest.main()
