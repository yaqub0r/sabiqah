# Biography viewing protocol 1.1.0

Sabiqah owns this protocol. A book project can declare the `biography` view and this exact version against its own immutable public distribution. The viewer can support several protocol versions at once. The original [1.0.0](../v1/README.md) and retained Bukhari formats remain independently readable. A change to the viewer has its own Git revision and deployment identity.

## Declaration and resources

The [manifest schema](manifest.schema.json) specifies the `review-corpus-5.0.0` profile. Bind the native corpus ID and its original public manifest digest, the immutable upstream distribution, the ordered section references, and every resource checksum. Section IDs describe reading partitions. Stable item IDs are independent of printed numbers, which may repeat. A retained edition preserves the IDs originally issued with that edition.

The [summary](summary.schema.json), [index](index.schema.json) and [section](section.schema.json) use the closed native reader types. This profile requires schema 5.0.0 for all three and all items, even where the underlying types also describe historical native schemas. The summary assigns each eligible item to a source and rights cohort. Each section preserves bilingual titles and passages, preceding headings, source citations, printed pages, formula policy, machine and human review, and unresolved work. The exclusion report matches the original public corpus validator. The exact original UTF-8 item bytes are grouped in `item-groups/HH.json`, where HH is the first two lowercase hex digits of SHA-256 of the UTF-8 item ID. Each group maps its item IDs to their original JSON strings. This preserves the hashes recorded by review events.

All imported bytes must match the reviewed view pin and verified native inventory. A producer declaration for its canonical entries and a consumer projection that includes additional historical cohorts have distinct scope. These two retained views are consumer projections. Both bind the same canonical release with 12,303 entries. Each public corpus includes those entries and 1,405 contextual passages. All 13,708 rows belong to the current distribution cohort. Eight additional cohort descriptors preserve historical source and rights records with zero current members. Fourteen quarantined items are accounted for outside the reader.

## Local intake and selection

Use the original, public corpus root with its manifest, item and section files, index, summary, quarantine and public exclusions. The adapter runs the existing eligibility validator and preserves the original public section and item bytes. Use a new output directory. Review the printed pin against the independently obtained original release and native corpus identity before committing it to `evidence/releases/BOOK.EDITION.view-pin.json`.

```sh
python scripts/prepare_biography_view.py PUBLIC_CORPUS EMPTY_VIEW_DIRECTORY --book-source CANONICAL_CHECKOUT --binding-sha256 REVIEWED_BINDING_SHA256
pnpm book-view validate EMPTY_VIEW_DIRECTORY PUBLIC_CORPUS CANONICAL_CHECKOUT REVIEWED_BINDING_SHA256
pnpm book-view import al-isabah EDITION EMPTY_VIEW_DIRECTORY PUBLIC_CORPUS CANONICAL_CHECKOUT
pnpm book-view status al-isabah
pnpm book-view select al-isabah EDITION EXPECTED_REVISION
```

The immutable [producer declaration and binding](https://github.com/yaqub0r/al-isabah/tree/33e5da084d267ca864ff24ba2cfc00a60b2dc4e1) identify the book’s chosen protocol and canonical source. Its acceptance is tracked in [Al-Isabah #108](https://github.com/yaqub0r/al-isabah/issues/108). Both reviewed historical pins require the book-owned source receipt with SHA-256 `dd8f6fa216d6b8471558197bbe4c6a3c57be0dfe0a8789713985e0080597d273`. Supply `--book-source CANONICAL_CHECKOUT --binding-sha256 REVIEWED_BINDING_SHA256` during preparation. The adapter reads the book’s profile and release receipt, checks the declared view and exact Sabiqah schema digest, and cross-checks the canonical release, rights matrix and **entry-only** review counts against the selected corpus cohort. The resulting admission pin includes `sourceBindingSha256`. Pass `CANONICAL_CHECKOUT` after `PUBLIC_CORPUS` when importing with that pin. For a standalone check, run `pnpm book-view validate VIEW PUBLIC_CORPUS CANONICAL_CHECKOUT REVIEWED_BINDING_SHA256`. A declared release and the downstream public corpus can have different counts because a source entry can include preceding material. The downstream reader can materialize those passages separately.

The shared CLI selects local Wrangler R2 by default. The verified package occupies `public-corpora/BOOK/EDITION/`. Both books use the same immutable staging, conditional update and reader routing. Al-Isabah keeps its pre-existing native ingestion pointer at `current.json`; the view selector uses `view-current.json` to avoid overwriting it. An absent view selector preserves native reading. A malformed selector, missing bound object, unidentified corpus or incompatible profile fails closed.

The importer independently verifies each viewed resource against the native corpus manifest and the book release, reruns the public corpus eligibility checks, and creates a write-once binding from the native corpus ID to its manifest digest. That binding also applies to retained citations and selection. Historical native IDs included temporary pagination inputs before the original producer removed those inputs from emitted items. The original, independently reviewed corpus ID and complete immutable manifest preserve D1 approval and reading-progress identity.

Ordinary URLs resolve the selected edition. The browser pins subsequent reads, reports, reviews and progress to that edition, even when the active pointer later moves. Use the item’s **Cite this edition** link to retain its original record ID. The About page derives source and English reuse terms from the selected edition’s cohorts.

For a local browser proof, stage both views and a Bukhari control, start the standard Wrangler development server and set `BOOK_VIEW_BASE` to its loopback URL. Run `node tools/book-view/verify-biography-rollback.mjs CURRENT_PUBLIC_CORPUS PREVIOUS_PUBLIC_CORPUS`. The probe checks active and retained pages, item hashes, per-item rights, the unchanged Bukhari pointer and viewer shell, then returns to the current biography edition. In a disposable local D1 database, a synthetic active member with GitHub ID `local-biography-proof` and matching local-only `BIOGRAPHY_PROOF_SECRET` can additionally exercise approval and progress isolation. Receipts and screenshots stay in the ignored visual QA directory.

## Viewer phrase search

The importer builds an immutable `phrase-search-v1.json` alongside each admitted
biography edition. It contains compact token filters bound to the ordered public
section checksums. The reader checks candidate sections for exact consecutive
words and highlights the phrase in the original text. Search ignores case and
Arabic diacritics. The viewer index is derived separately from the upstream
distribution and published section files.

For a previously admitted edition, use `pnpm book-view index-search al-isabah
EDITION` locally or add `--development` before `index-search` to use the
existing development publisher profile. The command verifies the edition and
each public section before writing and reading back the derived index. Repeating
the command with the same edition and index format preserves the existing object.

## Correcting navigation for retained editions

Reader page groups use the entry’s volume and the earliest printed page within
that volume. Source references in other volumes remain visible on the entry.
The importer derives `reading-locations-v1.json` from verified public sections
and binds it to the edition index checksum. The reader uses this map to correct
page groups while continuing to fetch each entry from its original verified
section. The pinned index, section files, and citation IDs retain their original
bytes and identities.

For an edition admitted before this correction, run `pnpm book-view index-pages
al-isabah EDITION` locally or add `--development` before `index-pages` with the
existing development publisher profile. The command checks every section and
reports every entry with references outside its assigned volume.
