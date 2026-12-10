import {
  searchFile,
  sectionSearchFilter,
} from "../../packages/release-model/src/biographySearch.ts";
import { sha256 } from "../../packages/release-model/src/bookView.ts";

export async function publishPhraseSearch(
  manifest,
  prefix,
  readSection,
  putImmutable,
) {
  const filters = [];
  for (const ref of manifest.sections) {
    const text = await readSection(ref.id, ref.sha256);
    if ((await sha256(text)) !== ref.sha256)
      throw Error("Unverified search section");
    const section = JSON.parse(text);
    if (
      section.id !== ref.id ||
      section.corpusId !== manifest.corpusId ||
      section.items.length !== ref.count ||
      section.items.some((item) => item.publicEligibility !== "eligible")
    ) {
      throw Error("Search section is not bound to eligible edition content");
    }
    filters.push(
      sectionSearchFilter(
        section.items.flatMap((item) =>
          item.segments.flatMap((segment) => [segment.arabic, segment.english]),
        ),
      ),
    );
  }
  await putImmutable(
    prefix + "/" + searchFile,
    JSON.stringify({
      corpusId: manifest.corpusId,
      sections: manifest.sections.map(({ id, sha256 }) => [id, sha256]),
      filters,
    }),
  );
}
