import unittest
from reading_pages import reading_pages


class ReadingPagesTest(unittest.TestCase):
    def test_atomic_references_preserve_order_and_unpaginated_records(self):
        items = [{"id": "third", "volume": 2, "printedPageStart": None, "sequence": 3},
                 {"id": "second", "volume": 1, "printedPageStart": 26, "sequence": 2},
                 {"id": "first", "volume": 1, "printedPageStart": 25, "sequence": 1}]
        self.assertEqual(reading_pages(items), [
            {"volume": 1, "page": 25, "itemIds": ["first"]},
            {"volume": 1, "page": 26, "itemIds": ["second"]},
            {"volume": 2, "page": None, "itemIds": ["third"]}])
        self.assertEqual(items[0]["id"], "third")

    def test_many_records_on_one_page_have_no_copied_text(self):
        items = [{"id": f"item-{i}", "volume": 1, "sequence": i, "printedPageStart": 0,
                  "english": "Scholarly text must not be copied into navigation."} for i in range(3)]
        self.assertEqual(reading_pages(items), [{"volume": 1, "page": 0, "itemIds": ["item-0", "item-1", "item-2"]}])


if __name__ == "__main__":
    unittest.main()
