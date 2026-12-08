# Sabiqah

Sabiqah is a reader for scholarly works in the original language and in translation. Its first books come from the medieval Arabic literary tradition. Read the Arabic alongside a working English translation, follow an entry back to its sources, and see its review status.

The project welcomes scholarly works from other languages and traditions. Each book project publishes its own editions and decides which corrections enter the next release.

**Open the development reader:** [Al-Isabah](https://dev.sabiqah.org/works/al-isabah/) · [Sahih al-Bukhari](https://dev.sabiqah.org/works/sahih-al-bukhari/)

## Book delivery architecture

Sabiqah owns the viewing protocol and implements it in the reader. Each book repository owns its text, translation, attribution, review history, and reuse terms. The shared design lets a book declare its structure so the reader can present biographies and hadith in layouts suited to each.

```mermaid
flowchart TD
    A["Book repository publishes a versioned edition"] --> B["Shared importer verifies the edition"]
    B --> C["Cloudflare R2 retains verified editions by book"]
    C --> D["Sabiqah opens the active or cited edition"]
```

For ordinary reading, Sabiqah selects the book’s active edition. For an edition-specific citation, it selects the named edition and entry. Rolling back a book changes its active edition while preserving citations, the viewer deployment, and every other book’s selection. [Architecture decision and acceptance criteria](https://github.com/yaqub0r/sabiqah/issues/191)

Sabiqah’s Git repository holds the viewer code, protocol, release records, and test fixtures. The canonical book repositories publish the full editions. The [hosted Bukhari rollback](https://github.com/yaqub0r/sabiqah/issues/192#issuecomment-7524637308) demonstrates independent selection and permanent citations. [Al-Isabah alignment](https://github.com/yaqub0r/al-isabah/issues/108) tracks the biography view, including attribution and review state for each entry.

### What gets versioned

| What changes     | Who controls it            | Example                                                                                                                                                                                                       |
| ---------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Viewer release   | Sabiqah                    | Improving mobile typography can ship on the same protocol with the same book editions.                                                                                                                        |
| Viewing protocol | Sabiqah                    | The version identifies the fields a book can send and what they mean. A breaking change requires a new major version. Sabiqah adds support before a book adopts it and keeps older citable editions readable. |
| Book edition     | The canonical book project | A corrected translation produces a new edition and can keep the same protocol version. The earlier citation still identifies the earlier text.                                                                |

Book maintainers pin the protocol specification and validate their edition against it. The repository template carries that pin for new books. Existing books adopt updates through reviewed changes. [Viewing protocol, schemas, and examples](docs/book-views/v1/README.md) · [Book release contract](docs/architecture/book-release-contract.md)

## What you can reuse

| Material                                  | Applicable terms                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sabiqah software                          | [PolyForm Noncommercial 1.0.0](LICENSE.md) covers the viewer code and associated implementation materials.                                                                                                                                                                                                                                                                                |
| Al-Isabah edition                         | The book project publishes the current eligible Arabic and English under CC BY-NC-SA 4.0. The underlying medieval work is public domain. Broader commercial reuse of the edition is under review. [Current edition notice](https://github.com/yaqub0r/al-isabah/blob/7f4f8564eef5a9f30ee6dd93133549bc64d14156/SCHOLARLY_CONTENT_RIGHTS.md) · [Attribution](docs/attribution/al-isabah.md) |
| Sahih al-Bukhari edition                  | CC BY 4.0 permits commercial reuse of the project's original English, structure, and notes with attribution, a license link, and identification of changes. The Arabic transcription carries a separate OpenITI source notice. [Book-owned reuse guidance](https://github.com/yaqub0r/sahih-al-bukhari/blob/229821fb0b58f55b215a744f5f900e6aa69799e6/docs/reuse.md)                       |
| Legacy Sabiqah-authored scholarly content | The default for intentionally published contributions is [CC BY-NC-SA 4.0](CONTENT-LICENSE.md), subject to more specific notices.                                                                                                                                                                                                                                                         |

Third-party editions, scans, and annotations retain their own terms. Private research evidence is excluded from public releases. [Full notices](NOTICE.md) · [Content governance](docs/architecture/content-governance.md)

## Local development

Prerequisites are Node.js 22.12 or newer, pnpm 11, and Python 3.11 or newer.
The Python standard library verifies the pinned Sahih al-Bukhari working
release before development, type checking, and builds. The first run downloads
the exact public release; subsequent runs revalidate its ignored local cache.
See the [Bukhari attribution and ingestion record](docs/attribution/sahih-al-bukhari.md).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` runs the Astro reader with fixture data. Worker-backed enrollment is
run separately with `pnpm dev:worker` after copying `.dev.vars.example` to the
ignored `.dev.vars` file and supplying development-only values.

Use the [private translation intake](docs/development/private-translation-intake.md)
to verify and read working bilingual packages locally.

Before opening a pull request, run `pnpm check`.

## Contributor resources

- [Repository workflow](AGENTS.md), [design guide](docs/development/design-guide.md), and [contracts](docs/contracts/INDEX.md)
- [Cloud architecture](docs/architecture/cloud-foundation.md), [access model](docs/security/access-model.md), and [reviewer access](docs/security/reviewer-access.md)
- [Security policy](SECURITY.md), [credential rotation](docs/operations/credential-rotation.md), and [private evidence ingestion](docs/operations/private-evidence-ingestion.md)
- [Al-Isabah governance compatibility](docs/architecture/al-isabah-governance-compatibility.md) and [honorific presentation](docs/architecture/honorific-presentation.md)
