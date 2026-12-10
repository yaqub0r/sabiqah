import example from "../../docs/book-views/v1/example/manifest.json";
import pins from "../../evidence/releases/al-isabah-material-rights.json";
import type { BiographyManifest } from "../../packages/release-model/src/bookView";
const commit = "2ffee44d01d9f173ec81f48d4cd6c6faca0a746c";
export const counts = { entries: 12303, passages: 1405 };
export const manifest = {
  ...example,
  book: "al-isabah",
  corpusId: "example-corpus",
  scope: "Two biographies and one contextual passage.",
  review: "Human scholarly review is ongoing. Canonical promotion is blocked.",
  about: [
    {
      id: "source",
      title: "Sources and reuse",
      paragraphs: [
        "This retained public corpus combines independently attributed source cohorts.",
      ],
      items: [],
      links: [
        {
          label: "Canonical public distribution",
          url: "https://example.org/current-release",
        },
      ],
    },
  ],
} as unknown as BiographyManifest;

export function cohort(current: boolean, count: number) {
  return {
    id: current ? "distribution:" + commit.slice(0, 12) : "distribution:older",
    membership: { itemCount: count },
    upstream: {
      releaseTag: "public-working-" + (current ? commit : "older"),
      assetSha256: current ? pins[commit].archiveSha256 : "old",
    },
    rights: {
      arabicSource: {
        attribution: "OpenITI, JK000533 transcription",
        license: {
          spdx: "CC-BY-NC-SA-4.0",
          url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
        },
      },
      englishTranslation: {
        attribution: current ? "Al-Isabah project" : "Earlier contributors",
        license: {
          spdx: current ? "CC-BY-4.0" : "CC-BY-NC-SA-4.0",
          url: current
            ? "https://creativecommons.org/licenses/by/4.0/"
            : "https://creativecommons.org/licenses/by-nc-sa/4.0/",
        },
      },
    },
  };
}
