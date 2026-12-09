# Line endings and formatting

Sabiqah uses LF line endings for ordinary text on Windows, Linux, and macOS.
The root `.gitattributes` sets `* text=auto eol=lf`, so the repository policy
takes precedence over a contributor's global `core.autocrlf` setting. Do not
change your global Git configuration to make this repository pass formatting.

Use an editor configured to save UTF-8 text with LF endings. Run
`pnpm format:check` before committing; `pnpm format` applies the same Prettier
rules used in CI. A clean checkout should pass without a formatting rewrite.

## Checksum-bound exceptions

Release manifests and the synthetic Al-Isabah release fixture have explicit
`-text` attributes. Git must preserve their exact bytes because release
verification uses raw-byte checksums. Do not normalize those files or remove
their attributes as a formatting fix. Any intended release-byte change needs
the normal release verification and provenance review.

## Existing Windows checkouts

The policy was introduced in #167 and extended in #185. New checkouts receive
the intended endings automatically. An older working tree may still contain
CRLF bytes until Git checks its files out again.

1. Run `git status --short` and preserve all local changes before refreshing
   any file. Never reset or overwrite unrelated work to fix formatting.
2. Run `git ls-files --eol` to compare the committed/index (`i/`) and working
   (`w/`) endings. Ordinary text should show `i/lf`, `w/lf`, and `eol=lf`.
   `-text` release members retain their original bytes instead.
3. After verifying a particular tracked file has no local edits, refresh only
   that file with `git restore --source=HEAD --worktree -- path/to/file`.
4. Run `pnpm format:check` again and inspect `git diff`. Refreshing endings
   should not create a semantic change or a new commit.

Do not run a repository-wide renormalization as routine setup. If committed
text ever needs normalization, track it in an issue and isolate the
normalization in its own commit, with no content edits. Verify both the
Windows formatting gate and Linux CI, and retain the checksum-bound exceptions.
