import {
  searchFile,
  searchTerms,
  sectionSearchMatcher,
} from "../../../packages/release-model/src/biographySearch";
import { type CorpusContext } from "./corpus";
import { json } from "./http";

export async function searchBiographySections(
  bucket: R2Bucket,
  corpus: CorpusContext,
  query: string,
) {
  const terms = query.length <= 160 ? searchTerms(query) : [];
  if (!terms.length || terms.length > 24)
    return json(
      { error: "Enter a phrase of up to 160 characters and 24 words." },
      { status: 400 },
    );
  const edition = corpus.biography;
  const object =
    edition && (await bucket.get(corpus.prefix + "/" + searchFile));
  if (!edition || !object)
    return json(
      { error: "Phrase search is unavailable for this edition." },
      { status: 404 },
    );
  const index = await object.json<{
    corpusId: string;
    sections: [string, string][];
    filters: string[];
  }>();
  if (
    index.corpusId !== corpus.id ||
    index.filters.length !== edition.sections.length ||
    index.sections.length !== edition.sections.length ||
    edition.sections.some(
      (ref, i) =>
        index.sections[i]?.[0] !== ref.id ||
        index.sections[i]?.[1] !== ref.sha256,
    )
  )
    throw Error("Search index does not match the admitted edition");
  const matches = sectionSearchMatcher(terms);
  return json(
    {
      corpusId: corpus.id,
      edition: edition.edition,
      sections: edition.sections
        .filter((_, i) => matches(index.filters[i]!))
        .map((ref) => ref.id),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
