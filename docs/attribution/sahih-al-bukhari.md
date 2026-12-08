# Sahih al-Bukhari working release

The reader uses the immutable release [bukhari-complete-collection-working-8](https://github.com/yaqub0r/sahih-al-bukhari/releases/tag/public-working-38fa035bee6f28fed345f56fc8b6deb32cec6ac2).
The reviewed pin and exact upstream manifest are under evidence/releases/.
The archive SHA-256 is
`798c9871d8d0a4eb874951eb31863ab1a4b0ee95b4fb051720838ff80ffce648`.
The pin verifies the manifest's raw bytes, including line endings.

## Material rights matrix

The complete release contains 12,059 records across all 100 source divisions.
It includes 7,129 numbered report occurrences and 1,180 uncertainty disclosures.
Human scholarly review covers 0 of 12,059 records.
The owner authorized the exact public working release in the
[canonical approval](https://github.com/yaqub0r/sahih-al-bukhari/blob/38fa035bee6f28fed345f56fc8b6deb32cec6ac2/release/approvals/bukhari-complete-collection-working-8.json).

| Material                                                                           | Creator / role                                                        | Basis and classification                                                                                                                   | Obligations and limits                                                                                                                                         |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| English and project-authored structure/notes                                       | Sahih al-Bukhari project, original translation and annotation         | Authorship; CC BY 4.0; approved-for-publication for the pinned release                                                                     | Credit the project, link license/release, indicate presentation changes; no claim of human scholarly approval                                                  |
| Displayed classical Arabic                                                         | Muhammad ibn Ismail al-Bukhari; pinned OpenITI JK000110 transcription | Upstream scoped classical-text rationale and owner-approved external distribution; approved-for-publication only within this exact release | Preserve OpenITI CC BY-NC-SA 4.0 provenance notice, source revision and edition; no commercial permission from OpenITI or third-party rights waiver is claimed |
| Modern introductions, footnotes, editorial discussion, indices, corpus annotations | Third-party modern material                                           | Excluded; not admitted for publication                                                                                                     | Never acquire through this integration or include in public output                                                                                             |
| Private translation/review/execution evidence and restricted English witnesses     | Non-public research                                                   | Private-reference; excluded                                                                                                                | Never enter Git or deployment artifacts                                                                                                                        |

Arabic source revision: `44e1c36738a2bf5c14dafa232a6ae1891e6171cd`;
source artifact SHA-256:
`69e95684acfde24171d29dd7ba43ff2c8f9b54ade5e3ab0a73899c06671082b7`.
Edition: Mustafa Dib al-Bugha; Dar Ibn Kathir / al-Yamama, Beirut;
third edition, 1407 AH / 1987 CE; six volumes. Text-only, not scan-verified.
The owner accepts disclosed residual modern-editorial/database-rights risks.
This is an operational record of the upstream decision, not legal clearance.

## Public notice and presentation

The reader displays the upstream attribution, Arabic basis, residual-risk
statement, edition, exclusions and all source limitations. English and original
structure retain [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/);
OpenITI's [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
notice remains visible and is not represented as commercial permission.
Neither is replaced by Sabiqah's software/content licenses.

The book repository’s [reuse and attribution guidance](https://github.com/yaqub0r/sahih-al-bukhari/blob/8d0bbc3fcce87d13aa001381ed43b0a9508af20c/docs/reuse.md)
clarifies that CC BY permits commercial copying and adaptation of original
project contributions with attribution, a license link, and identification of
changes. The corpus notice does not create copyright in the underlying medieval
wording or impose a blanket noncommercial restriction on the original English.
Possible third-party editorial or database rights remain separate; owner risk
acceptance does not license them. This clarification does not modify the pinned
release or its provenance.

Sabiqah renders unchanged text into bilingual sections and expandable source
details. Every released uncertainty remains visible. During rollback to the
first working release, the reader also displays its ordered transmission paths.

## Reproducible ingestion and rollback

`pnpm build` and `pnpm dev` run `pnpm ingest:bukhari` first. Python 3.11+ and
the standard library verify the exact archive, safe five-member inventory,
closure, manifest, proposal, pinned closed record schema, Arabic checksums,
ordered source identities, printed report occurrences, review totals and disclosures.
In the graph-rich first release, ingestion also verifies Arabic spans and path order.
The downloaded archive and generated reader data stay in ignored `.runtime/`;
upstream HTML is verified but never executed or served. Astro retains the original static pages as the pre-activation fallback.

The input is a reviewed immutable release/tag/commit pin, not "latest". Normal
builds need network access only when that exact archive is absent. Cached bytes
are revalidated every time; corruption fails rather than silently redownloading.
Future releases require a reviewed pin/manifest update and consumer validation.
Once the Worker has a selected edition, rollback selects a retained immutable edition on the same deployment. See the [viewing specification and local verification procedure](../book-views/v1/README.md).
