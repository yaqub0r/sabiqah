import {
  projectReadingPages,
  type ReviewCorpusIndex,
} from "@sabiqah/release-model";

export const readingSizes = [1, 2, 3, 4, 5, 10, 20] as const;
export interface ReaderLocation {
  volume: number;
  page: number | null;
  size: number;
  review: "all" | "reviewed" | "unreviewed";
  unread: boolean;
}
const pageCache = new WeakMap<
  ReviewCorpusIndex,
  ReturnType<typeof projectReadingPages>
>();
export function readingPages(index: ReviewCorpusIndex) {
  if (index.readingPages) return index.readingPages;
  let pages = pageCache.get(index);
  if (!pages) {
    pages = projectReadingPages(index.items);
    pageCache.set(index, pages);
  }
  return pages;
}
export function volumeTitle(index: ReviewCorpusIndex, volume: number) {
  return (
    index.volumes?.find((v) => v.volume === volume)?.title ?? `Volume ${volume}`
  );
}
export function pageLabel(start: number | null, end = start) {
  return start === null
    ? "Unpaginated passages"
    : start === end
      ? `Page ${start}`
      : `Pages ${start}–${end}`;
}
export function readReaderLocation(
  index: ReviewCorpusIndex,
  url: URL,
): ReaderLocation {
  const params = url.searchParams;
  let anchor = url.hash.slice(1);
  try {
    anchor = decodeURIComponent(anchor);
  } catch {
    /* Preserve malformed legacy fragments. */
  }
  const target = index.items.find((item) => item.id === anchor);
  const oldSection = index.items.find(
    (item) => item.sectionId === params.get("section"),
  );
  const volume =
    target?.volume ?? oldSection?.volume ?? Number(params.get("volume"));
  const pages = readingPages(index);
  const available = pages.filter((page) => page.volume === volume);
  const selected = available.length
    ? available
    : pages.filter((page) => page.volume === pages[0]?.volume);
  const requestedSize = Number(params.get("size"));
  const size = readingSizes.some((candidate) => candidate === requestedSize)
    ? requestedSize
    : 5;
  const requested = params.get("page");
  const numeric = Number(requested);
  const legacyStart = params.get("section")?.match(/pages-(\d+)-\d+$/)?.[1];
  const first = selected.find((page) => page.page !== null)?.page ?? null;
  const max = selected.reduce((n, p) => Math.max(n, p.page ?? 0), 0);
  const requestedPage =
    requested === "unpaginated" && selected.some((p) => p.page === null)
      ? null
      : requested !== null &&
          Number.isInteger(numeric) &&
          numeric >= 0 &&
          numeric <= max
        ? numeric
        : oldSection
          ? Number(legacyStart ?? oldSection.printedPageStart ?? first)
          : first;
  // A fragment scrolls within an explicitly shared window when it already
  // contains that entry; only an out-of-window entry changes the window.
  const containsTarget =
    target &&
    Number(params.get("volume")) === target.volume &&
    (target.printedPageStart === null
      ? requestedPage === null
      : requestedPage !== null &&
        target.printedPageStart >= requestedPage &&
        target.printedPageStart < requestedPage + size);
  const page =
    target && !containsTarget ? target.printedPageStart : requestedPage;
  const review = params.get("review");
  return {
    volume: selected[0]?.volume ?? 1,
    page,
    size,
    review: review === "reviewed" || review === "unreviewed" ? review : "all",
    unread: params.get("reading") === "unread",
  };
}
export function windowItems(
  index: ReviewCorpusIndex,
  location: ReaderLocation,
) {
  const ids = new Set(
    readingPages(index)
      .filter(
        (p) =>
          p.volume === location.volume &&
          (location.page === null
            ? p.page === null
            : p.page !== null &&
              p.page >= location.page &&
              p.page < location.page + location.size),
      )
      .flatMap((p) => p.itemIds),
  );
  return index.items
    .filter((item) => ids.has(item.id))
    .sort(
      (a, b) =>
        a.sequence - b.sequence || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
}
export function readerUrl(
  index: ReviewCorpusIndex,
  location: ReaderLocation,
  current: URL,
  anchor = current.hash,
) {
  const url = new URL(current);
  url.searchParams.set("volume", String(location.volume));
  url.searchParams.set(
    "page",
    location.page === null ? "unpaginated" : String(location.page),
  );
  url.searchParams.set("size", String(location.size));
  const section = windowItems(index, location)[0]?.sectionId;
  if (section) url.searchParams.set("section", section);
  else url.searchParams.delete("section");
  if (location.review === "all") url.searchParams.delete("review");
  else url.searchParams.set("review", location.review);
  if (location.unread) url.searchParams.set("reading", "unread");
  else url.searchParams.delete("reading");
  url.hash = anchor;
  return url.pathname + url.search + url.hash;
}
