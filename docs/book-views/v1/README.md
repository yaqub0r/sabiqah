# Sabiqah book viewing format 1.0.0

Sabiqah maintains this specification, the [manifest schema](manifest.schema.json),
[section schema](section.schema.json), [reference declaration](example/manifest.json)
and the validator in `packages/release-model/src/bookView.ts` at one Git revision.
A book maintainer pins that full revision and verifies the packaged declaration
with `pnpm book-view validate PATH` from the pinned checkout. Use the
repository's locked dependencies. `pnpm book-view:test` checks the exported
schemas against the executable model. The reference example uses invented
biographies and has no publication authority.

## Edition declaration

The canonical book project chooses its view and owns its content, source
decisions, review metadata, rights and release. Include the declaration's exact
SHA-256 digest in the immutable distribution closure. Sabiqah independently
reviews the release provenance, rights decision and digest before importing.
A valid schema alone conveys no eligibility or rights.

The envelope separates the registered book slug, immutable edition ID, view
(`hadith` or `biography`) and exact viewing format version. `source` identifies
the upstream book, release URL, release ID, source commit and exact upstream
manifest digest. To avoid a hash cycle, bind the declaration to a separate
source manifest containing the scholarly inputs. The outer release closure binds
both that source manifest and the declaration. `origin` identifies a book's
declaration or a locally constructed compatibility projection.

The manifest orders sections and gives each a unique route-safe ID, title,
record count and digest. Every `sections/ID.json` is UTF-8 JSON. Hash the exact
file bytes, including any final newline. Every stable entry ID occurs exactly
once in the edition and entry ordinals increase in reading order across sections.
Printed labels and numbers may repeat. Retain stable IDs across corrections
and record supersession in the canonical release. A permanent citation includes
the book, edition, section and stable entry fragment.

Each entry supplies independent English and Arabic text, its own review
disclosure, labeled uncertainties and ordered optional evidence groups. A
biographical entry can put its bilingual titles in the text and its source
discussion in evidence. A hadith record retains its printed label and can
expose source boundaries, a transmission path and its ordered evidence lines.
English and Arabic evidence lines carry their language and direction. The
reader renders plain text and validated HTTPS source links. Book data cannot
supply scripts or arbitrary markup. The manifest supplies edition-specific
scope, review, attribution, source limitations and About sections.

## Admission and rendering

The two closed schemas define supported fields. New fields, versions and view
types require explicit consumer support. A change to required structure,
meaning, navigation or earlier edition interpretation is a breaking change.
Ship and exercise the consumer's old and new read paths before accepting an
upstream upgrade. Retain the decoder for every edition that remains citable.
Changing existing bytes under the same edition identity is rejected.

New conforming books use the existing view renderer and importer. Add their
slug to `packages/release-model/src/viewBooks.json`, register a catalog link
and review a pin at `evidence/releases/BOOK.EDITION.view-pin.json`. The pin
requires `book`, `edition`, `classification: approved-for-publication`,
`repository`, `sourceCommit`, and the declaration's `manifestSha256`. Verify
that digest against the canonical immutable release closure before approving
the pin. Keep book-specific rights judgments and license notices with their
material. A wholly new view also requires a renderer, version and fixtures.

## Storage and selection

The verified storage path follows Al-Isabah's model:
`public-corpora/BOOK/EDITION/manifest.json` and `sections/ID.json` underneath
the same prefix, selected independently by `public-corpora/BOOK/current.json`.
A bucket belongs to one environment. Existing Al-Isabah corpora retain their
own envelope and reader, including cohort-level rights, progress and review
overlays. Its migration requires a separate acceptance run under Sabiqah #191.

The importer validates the whole candidate, creates sections conditionally,
reads them back, and makes the manifest visible last. An immutable manifest digest reserves each edition identity and verifies retained citations. A retry accepts identical
bytes only. Selection revalidates the manifest and every stored section, then
conditionally replaces the pointer using its previously observed ETag. Each
selection has a fresh revision to detect intervening changes even after a
round trip to the same edition. Re-selecting an already active edition leaves
its revision intact. Failures leave the previous selection in place.

Ordinary links resolve the active edition on each request. The reader pins
each requested section and its source metadata to that same manifest; explicit
edition links skip the active pointer. The Worker retains the existing bundled
Bukhari edition as a first-deployment fallback when its pointer is absent.
Malformed pointers, missing selected editions, damaged sections, and
unsupported versions fail closed. A static Astro preview exercises the
fallback. Use the development Worker for edition acceptance.

## Local verification and adoption

From the issue checkout, install locked dependencies and build the viewer.
`pnpm dev:worker` starts the normal application with local R2 and D1. In a
second shell, stage the reviewed legacy and current input:

```sh
pnpm book-view import sahih-al-bukhari bukhari-opening-faith-working-1
pnpm book-view import sahih-al-bukhari bukhari-complete-collection-working-8
pnpm book-view status sahih-al-bukhari
pnpm book-view select sahih-al-bukhari bukhari-complete-collection-working-8 absent
```

Pass the revision returned by `status` instead of `absent` after the first
activation. The local CLI uses Wrangler's local R2 binding. Supply the approved
package directory as the final `import` argument for a book declaration.
For Bukhari compatibility inputs, the verifier uses the committed release
pins and original immutable archives. `PYTHON` can name the installed Python
executable. Sabiqah never fetches mutable book text or serves upstream HTML.

The current projection has format `1.0.0`; the retained first-release graph
adapter uses `sahih-al-bukhari-distribution-1` and preserves the historical
graph shape. Both derive from actual published releases. Neither release
declared Sabiqah's new format upstream. A book-side adoption proposes an
explicit format pin, schema and validator change, migration notes, synthetic
fixtures and a future checksum-bound export. The canonical maintainer owns
review and release. The content-free book template may propagate a reviewed
pin after the Bukhari proof. The Al-Isabah adoption must preserve its per-item
cohorts, source and rights bindings and existing review overlays.

For the local browser proof, place the **already public** Al-Isabah index,
summary and one matching reading section in the same simulator with their
original bytes and the corresponding corpus pointer. Keep the section at
`.runtime/book-view-control/section.json` for the independent comparison.
Apply the existing D1 migrations locally. With the complete Bukhari edition
selected and the development Worker running, use
`BOOK_VIEW_BASE=http://127.0.0.1:8787 node tools/book-view/verify-rollback.mjs`.
It checks both edition citations and the second book at current, rollback
and restored states, and records screenshots and hashes in ignored storage.
This proof uses local development and presented public material. A published
producer adoption and hosted activation require their own receipts.


## Hosted development

The same CLI targets the private development R2 bucket when the operator
explicitly passes `--development` before the action, provides the development
`CLOUDFLARE_ACCOUNT_ID`, and uses the established local `sabiqah-r2-dev`
AWS profile. The bucket and account endpoint shape are fixed. For an authorized
operation, run `pnpm book-view --development status BOOK`, import the reviewed
edition, then select it using the captured revision. Preserve the receipts and
confirm the active and retained public reader URLs. The S3 adapter uses R2
[conditional writes](https://developers.cloudflare.com/r2/api/s3/conditional-operations/)
for both immutable creation and pointer changes. A denied or unsupported
condition fails closed. Running local acceptance does not perform these steps.