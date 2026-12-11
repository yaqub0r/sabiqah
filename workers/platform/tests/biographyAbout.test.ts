// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { ReviewCorpusSummary } from "../../../packages/release-model/src/reviewCorpus";
import { biographyAboutHtml } from "../src/biographyView";
import {
  manifest,
  cohort,
  counts,
} from "../../../tests/fixtures/biography-about";
function render(cohorts: ReturnType<typeof cohort>[], edition = manifest) {
  // Rendering receives an already-validated summary; only the fields it uses are needed here.
  const summary = {
    corpus: { id: manifest.corpusId, cohorts },
    counts,
  } as unknown as ReviewCorpusSummary;
  const html = biographyAboutHtml(edition, summary);
  document.body.innerHTML = html;
  return html;
}

describe("biography About presentation", () => {
  it("shows current rights once, omits empty history and preserves old About fragments", () => {
    const html = render([cohort(false, 0), cohort(true, 3), cohort(false, 0)]);
    expect(
      document.querySelector(".biography-about .eyebrow")?.textContent?.trim(),
    ).toBe(manifest.category);
    expect(document.querySelectorAll("h2")).toHaveLength(3);
    expect(document.querySelector("#source")?.textContent).toBe(
      "Current distribution",
    );
    expect(html).toContain("CC BY 4.0");
    expect(html).not.toContain("Earlier contributors");
    expect(html).not.toContain("Public distribution older");
    expect(document.querySelector("#cohort-3")).not.toBeNull();
    expect(document.body.textContent).toContain(
      "12,303 biographies and 1,405 contextual passages.",
    );
    expect(document.body.textContent).toContain(
      "Working edition. Scholarly review is ongoing.",
    );
    expect(document.body.textContent).not.toContain("Canonical promotion");
    expect(document.body.textContent).toContain(
      "Page references are not scan-verified",
    );
    expect(
      document.querySelector('a[href="https://example.org/current-release"]'),
    ).not.toBeNull();
    expect(
      document.querySelector(
        'a[href="/works/al-isabah/editions/example-v1/coverage/"]',
      ),
    ).not.toBeNull();
  });

  it("keeps applicable older terms in retained and mixed editions without repeating shared credits", () => {
    render([cohort(false, 3)]);
    expect(document.body.textContent).toContain(
      "English translation is licensed under CC BY-NC-SA 4.0",
    );
    expect(document.body.textContent).not.toContain("CC BY 4.0");
    const mixed = render([cohort(true, 2), cohort(false, 1)]);
    expect(document.body.textContent).toContain(
      "Earlier translations in this edition retain CC BY-NC-SA 4.0",
    );
    expect(document.body.textContent).toContain("Earlier contributors");
    expect(mixed.match(/Arabic transcription: OpenITI/g)).toHaveLength(1);
  });

  it("escapes attribution text and rejects a different edition's summary", () => {
    const source = cohort(false, 1);
    source.rights.englishTranslation.attribution =
      '<img src="bad" onerror="alert(1)">';
    render([source]);
    expect(document.querySelector("img")).toBeNull();
    expect(document.body.textContent).toContain(
      source.rights.englishTranslation.attribution,
    );
    expect(() =>
      render([source], { ...manifest, corpusId: "different" }),
    ).toThrow("Invalid biography rights summary");
  });
});
