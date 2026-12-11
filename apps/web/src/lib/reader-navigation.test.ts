import { describe, expect, it } from "vitest";
import {
  applyReadingLocations,
  parseReviewCorpusIndex,
  projectReadingPages,
  type ReviewCorpusIndex,
} from "@sabiqah/release-model";
import {
  readReaderLocation,
  readerUrl,
  windowItems,
  volumeTitle,
} from "./reader-navigation";

function listed(id: string, page: number | null, sequence: number, volume = 1) {
  return {
    id,
    volume,
    sequence,
    printedPageStart: page,
    printedPageEnd: page,
    kind: "entry" as const,
    sectionId: `volume-${volume.toString().padStart(2, "0")}-pages-${page !== null && page > 25 ? "0026-0050" : "0001-0025"}`,
    titleEn: id,
    titleAr: "اسم",
    printedEntryNumber: sequence + 1,
    translationState: "translated" as const,
    machineAssessment: "passed" as const,
    humanReview: "unreviewed" as const,
    unresolvedCount: 0,
  };
}
const index: ReviewCorpusIndex = {
  schemaVersion: "2.0.0",
  corpusId: "fixture-corpus",
  items: [
    listed("entry-one", 24, 1),
    listed("entry-two", 25, 2),
    listed("entry-three", 26, 3),
    listed("entry-four", null, 4),
    listed("entry-five", 1, 5, 2),
  ],
};
describe("atomic reader navigation", () => {
  it("composes across old bundles in book order without copying or repeating a record", () => {
    const pages = projectReadingPages(index.items);
    expect(pages.flatMap((p) => p.itemIds)).toEqual(
      index.items.map((i) => i.id),
    );
    expect(pages[3]).toEqual({
      volume: 1,
      page: null,
      itemIds: ["entry-four"],
    });
    expect(JSON.stringify(pages)).not.toContain("titleEn");
    const items = windowItems(index, {
      volume: 1,
      page: 24,
      size: 3,
      review: "all",
      unread: false,
    });
    expect(items.map((i) => i.id)).toEqual([
      "entry-one",
      "entry-two",
      "entry-three",
    ]);
    expect(new Set(items.map((i) => i.sectionId)).size).toBe(2);
  });
  it("corrects a retained entry's page without changing where its bytes are fetched", () => {
    const entry = listed("isabah-entry-00001537", 3, 1537);
    const original = { ...index, items: [entry, ...index.items] };
    const corrected = applyReadingLocations(
      { ...original, readingPages: projectReadingPages(original.items) },
      {
        corpusId: original.corpusId,
        locations: [
          {
            id: entry.id,
            volume: 1,
            printedPageStart: 619,
            printedPageEnd: 619,
          },
        ],
      },
    );
    const oldUrl = new URL("https://sabiqah.org/?volume=1&page=1");
    expect(
      windowItems(corrected, readReaderLocation(corrected, oldUrl)),
    ).toEqual([]);
    oldUrl.hash = entry.id;
    const destination = readReaderLocation(corrected, oldUrl);
    expect(destination).toMatchObject({ volume: 1, page: 619 });
    expect(windowItems(corrected, destination)).toEqual([
      { ...entry, printedPageStart: 619, printedPageEnd: 619 },
    ]);
    expect(entry.printedPageStart).toBe(3);
  });
  it("validates exported page membership, including reordered JSON properties", () => {
    const readingPages = projectReadingPages(index.items).map((p) => ({
      itemIds: p.itemIds,
      page: p.page,
      volume: p.volume,
    }));
    expect(
      parseReviewCorpusIndex({ ...index, readingPages }).readingPages,
    ).toEqual(readingPages);
    expect(() =>
      parseReviewCorpusIndex({ ...index, readingPages: readingPages.slice(1) }),
    ).toThrow(/every indexed record/);
  });
  it("retains old section links and resolves an entry anchor across volumes", () => {
    const old = readReaderLocation(
      index,
      new URL(
        "https://sabiqah.org/works/al-isabah/?volume=1&section=volume-01-pages-0026-0050",
      ),
    );
    expect(old).toMatchObject({ volume: 1, page: 26, size: 5 });
    expect(
      readReaderLocation(
        index,
        new URL("https://sabiqah.org/works/al-isabah/?volume=1#entry-five"),
      ),
    ).toMatchObject({ volume: 2, page: 1 });
  });

  it("keeps a shared page window when its fragment points to an entry within it", () => {
    expect(
      readReaderLocation(
        index,
        new URL("https://sabiqah.org/?volume=1&page=24&size=3#entry-three"),
      ),
    ).toMatchObject({ page: 24, size: 3 });
    expect(
      readReaderLocation(
        index,
        new URL("https://sabiqah.org/?volume=1&page=24&size=1#entry-three"),
      ),
    ).toMatchObject({ page: 26, size: 1 });
  });
  it("keeps size, filters, unpaginated passages and pinned edition paths in shareable URLs", () => {
    const source = new URL(
      "https://sabiqah.org/works/al-isabah/editions/retained-edition/?page=24&size=3&volume=1&review=reviewed&reading=unread",
    );
    const location = readReaderLocation(index, source);
    expect(location).toEqual({
      volume: 1,
      page: 24,
      size: 3,
      review: "reviewed",
      unread: true,
    });
    const url = new URL(
      readerUrl(index, { ...location, page: null }, source),
      source,
    );
    expect(url.pathname).toBe(source.pathname);
    expect(readReaderLocation(index, url)).toMatchObject({
      page: null,
      size: 3,
    });
    expect(
      windowItems(index, { ...location, page: null }).map((i) => i.id),
    ).toEqual(["entry-four"]);
  });
  it("rejects invalid sizes and supports full chapter names alongside Volume N fallbacks", () => {
    expect(
      readReaderLocation(
        index,
        new URL("https://sabiqah.org/?size=99&page=NaN"),
      ),
    ).toMatchObject({ size: 5, volume: 1, page: 24 });
    const title =
      "This is a long chapter name but we need to be able to handle it";
    expect(volumeTitle({ ...index, volumes: [{ volume: 1, title }] }, 1)).toBe(
      title,
    );
    expect(volumeTitle(index, 2)).toBe("Volume 2");
  });
});
