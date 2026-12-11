import { sha256 } from "../../packages/release-model/src/bookView.ts";
import {
  crossVolumeLocation,
  readingLocationsFile,
} from "../../packages/release-model/src/readingLocations.ts";

export async function publishReadingLocations(
  manifest,
  prefix,
  readSection,
  putImmutable,
) {
  const locations = [];
  for (const ref of manifest.sections) {
    const text = await readSection(ref.id, ref.sha256);
    if ((await sha256(text)) !== ref.sha256)
      throw Error("Unverified reading location section");
    const section = JSON.parse(text);
    if (
      section.id !== ref.id ||
      section.corpusId !== manifest.corpusId ||
      section.items.length !== ref.count ||
      section.items.some((item) => item.publicEligibility !== "eligible")
    ) {
      throw Error("Reading locations require admitted public edition content");
    }
    for (const item of section.items) {
      const location = crossVolumeLocation(item);
      if (location) locations.push(location);
    }
  }
  await putImmutable(
    prefix + "/" + readingLocationsFile,
    JSON.stringify({
      corpusId: manifest.corpusId,
      indexSha256: manifest.resources.index,
      locations,
    }),
  );
  return locations;
}
