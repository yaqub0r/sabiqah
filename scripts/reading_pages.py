"""One-page presentation references; never copies or splits scholarly text."""


def printed_page_bounds(item):
    pages = [
        page["printedPage"]
        for segment in item.get("segments", [])
        for page in segment.get("pages", [])
        if page.get("volume") == item["volume"] and page.get("printedPage") is not None
    ]
    return (min(pages), max(pages)) if pages else (None, None)


def reading_pages(items):
    pages = {}
    for item in sorted(items, key=lambda row: (row["volume"], row["sequence"], row["id"])):
        key = (item["volume"], item["printedPageStart"])
        pages.setdefault(key, []).append(item["id"])
    return [{"volume": volume, "page": page, "itemIds": pages[(volume, page)]}
            for volume, page in sorted(pages, key=lambda key: (key[0], float("inf") if key[1] is None else key[1]))]
