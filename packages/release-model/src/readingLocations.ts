import type { ReviewCorpusIndex, ReviewCorpusItem } from "./reviewCorpus";

export const readingLocationsFile = "reading-locations-v1.json";

export interface ReadingLocationCorrection {
  id: string;
  volume: number;
  printedPageStart: number | null;
  printedPageEnd: number | null;
}

export function pagesByVolume(item: Pick<ReviewCorpusItem, "segments">) {
  const volumes = new Map<number, Set<number>>();
  for (const segment of item.segments) {
    for (const { volume, printedPage } of segment.pages) {
      if (printedPage === null) continue;
      const pages = volumes.get(volume) ?? new Set<number>();
      pages.add(printedPage);
      volumes.set(volume, pages);
    }
  }
  return volumes;
}

export function crossVolumeLocation(
  item: Pick<ReviewCorpusItem, "id" | "volume" | "segments">,
): ReadingLocationCorrection | null {
  const volumes = pagesByVolume(item);
  if ([...volumes.keys()].every((volume) => volume === item.volume))
    return null;
  const pages = [...(volumes.get(item.volume) ?? [])];
  return {
    id: item.id,
    volume: item.volume,
    printedPageStart: pages.length ? Math.min(...pages) : null,
    printedPageEnd: pages.length ? Math.max(...pages) : null,
  };
}

export function applyReadingLocations(
  index: ReviewCorpusIndex,
  overlay: { corpusId: string; locations: ReadingLocationCorrection[] },
): ReviewCorpusIndex {
  if (overlay.corpusId !== index.corpusId)
    throw Error(
      "The edition changed while loading. Reload to open a consistent edition.",
    );
  if (!overlay.locations.length) return index;
  const locations = new Map(overlay.locations.map((row) => [row.id, row]));
  const items = index.items.map((row) => {
    const location = locations.get(row.id);
    if (!location) return row;
    if (location.volume !== row.volume)
      throw Error("Reading location does not match the edition volume.");
    return { ...row, ...location };
  });
  // The original section ID still identifies the verified storage object.
  // Rebuild reader page groups from the corrected rows on demand.
  return { ...index, items, readingPages: undefined };
}
