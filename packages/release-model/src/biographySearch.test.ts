import { expect, it } from "vitest";
import {
  phraseExcerpt,
  searchTerms,
  sectionSearchFilter,
  sectionSearchMatcher,
} from "./biographySearch";

it("finds normalized phrases while highlighting the original edition text", () => {
  const english = "She met the Prophet. The meeting was brief.";
  const arabic = "قيل إنه لَقِيَ النَّبِيَّ في مكة.";
  const filter = sectionSearchFilter([english, arabic]);
  for (const [query, text, original] of [
    ["MET THE PROPHET", english, "met the Prophet"],
    ["لقي النبي", arabic, "لَقِيَ النَّبِيَّ"],
    ["مكة", arabic, "مكة"],
  ] as const) {
    const terms = searchTerms(query);
    expect(sectionSearchMatcher(terms)(filter)).toBe(true);
    expect(phraseExcerpt(text, terms)?.match).toBe(original);
  }
  expect(sectionSearchMatcher(searchTerms("unknown edition"))(filter)).toBe(
    false,
  );
  expect(phraseExcerpt(english, searchTerms("met Prophet"))).toBeNull();
});
