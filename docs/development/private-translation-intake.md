# Private translation intake

A translation producer can give Sabiqah an ordered bilingual working package
without a book-specific importer. The intake runs locally with Python 3.11 or
newer. It accepts the supplied source text and English together with per-unit
review disclosures and reader-facing uncertainty summaries.

In the Sabiqah checkout, provide the package directory and the original text
to verify that both contain exactly the same source bytes.

```sh
python scripts/ingest_private_translation_distribution.py /path/to/package --source /path/to/original.txt
```

A successful intake prints a JSON receipt with the manifest and member hashes,
source coverage, original-match result, unit count, uncertainty counts, and
declared review counts. Without `--source`, the receipt reports the comparison
as unverified. A malformed package fails before it creates reader data.

Add `--reader-data` to write the normalized `sabiqah-private-reader-v1` JSON
to stdout. Its `intake` field contains the receipt, and `units` contains the
validated bilingual rows in source order. Save this output only in authorized
private storage.

Add `--serve` to open the validated package in Sabiqah's local reader. Open the
`http://127.0.0.1` URL printed to stderr while the command runs. The server binds
only to loopback, serves a single read-only page, and stops with Ctrl+C.

## Package format

The package is a directory with exactly three regular files. `source.txt` holds
the supplied UTF-8 text, with its original bytes and line endings.
`manifest.json` and `units.jsonl` use UTF-8 without a byte order mark.
`units.jsonl` contains one JSON object per line in source order and ends with LF.
The directory and its three direct members must have no links.

The manifest has the following required keys.

| Key                   | Value                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `contract`            | `private-translation-v1`                                                                                     |
| `visibility`          | `private`                                                                                                    |
| `publicationEligible` | `false`                                                                                                      |
| `title`               | Nonblank display title                                                                                       |
| `sourceLanguage`      | Lowercase language tag such as `ar`                                                                          |
| `targetLanguage`      | `en`                                                                                                         |
| `unitCount`           | Positive integer                                                                                             |
| `files`               | Object keyed by `source.txt` and `units.jsonl`, each with integer `bytes` and lowercase hexadecimal `sha256` |

Each row has the following required keys.

| Key                        | Value                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `id`                       | `unit-000001`, `unit-000002`, and so on, using the ordinal padded to at least six digits                          |
| `ordinal`                  | Consecutive integer starting at 1                                                                                 |
| `sourceStart`, `sourceEnd` | Start-inclusive and end-exclusive byte offsets into `source.txt`                                                  |
| `source`                   | UTF-8 text that reproduces exactly the bytes of the declared span                                                 |
| `english`                  | Nonblank English text                                                                                             |
| `uncertainties`            | Array of nonblank reader-facing summaries, empty when the producer reports no outstanding uncertainties           |
| `review`                   | Object with `sourceFidelity` and `englishAccuracy` both set to `machine-reviewed` and `human` set to `unreviewed` |

The first source span starts at zero. Each nonempty span starts at the previous
span's end, and the final span reaches the end of the file. This covers every
separator and line ending as well as the visible text. All described objects
have a closed set of keys. Leave working notes, review receipts, and comparison
witnesses in their authorized private locations.

Review states are producer disclosures. Intake checks their form and displays
them for the reader. Keep the package, normalized data, and preview private.
The public reader continues to consume eligible, pinned releases through the
[book release contract](../architecture/book-release-contract.md).
