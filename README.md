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

### Al-Isabah

1. Ibn Hajar al-Asqalani’s medieval Arabic text is in the public domain.
2. The digital Arabic text comes from [OpenITI](https://github.com/OpenITI/0875AH/blob/5835c183b8bbf4ea454d5c1be2b168b669403771/data/0852IbnHajarCasqalani/0852IbnHajarCasqalani.IsabaFiTamyiz/0852IbnHajarCasqalani.IsabaFiTamyiz.JK000533-ara1.mARkdown).
3. Al-Isabah’s English translation is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit the Al-Isabah project. [Book-owned reuse notice](https://github.com/yaqub0r/al-isabah/blob/2ffee44d01d9f173ec81f48d4cd6c6faca0a746c/docs/issue-103-successor-notice.md) · [Earlier edition and source details](docs/attribution/al-isabah.md)

### Sahih al-Bukhari

1. The medieval Arabic text of _Sahih al-Bukhari_ is in the public domain.
2. The digital Arabic text comes from [OpenITI](https://github.com/OpenITI/0275AH/blob/44e1c36738a2bf5c14dafa232a6ae1891e6171cd/data/0256Bukhari/0256Bukhari.Sahih/0256Bukhari.Sahih.JK000110-ara1.completed).
3. The Sahih al-Bukhari project’s English translation is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit the Sahih al-Bukhari project. [Book-owned reuse guidance](https://github.com/yaqub0r/sahih-al-bukhari/blob/8d0bbc3fcce87d13aa001381ed43b0a9508af20c/docs/reuse.md)

### Sabiqah materials

[PolyForm Noncommercial 1.0.0](LICENSE.md) covers the viewer software. Legacy Sabiqah-authored scholarly contributions use [CC BY-NC-SA 4.0](CONTENT-LICENSE.md) unless a more specific notice applies.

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
