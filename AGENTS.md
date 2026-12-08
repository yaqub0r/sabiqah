# Repository workflow

## Issue-first development

Every repository change must be associated with a GitHub issue before work
begins. Keep work within the issue scope and reference the issue in commits and
pull requests.

## Realtime voice pronunciation

When conversation context indicates realtime voice, use original-language
spelling and this local glossary. Preserve consonant distinctions and vowel
length, pronounce names naturally, and apply user corrections consistently.
The transliterations and macrons below are explanatory only; keep ordinary
Latin spellings in prose.

- **Sabiqah** — **سَابِقَة** — _sābiqah_ — approximately /saː.bi.qa/ in careful
  Modern Standard Arabic. Keep the initial **سَا** clearly long with alif/ā,
  keep **بِ** short as _bi_, and pronounce **ق** as qāf, not kāf.
- **Al-Isabah** — **الإِصَابَة** — _al-iṣābah_ — approximately
  /al.ʔi.sˤaː.ba/. Use emphatic ṣād **ص** and a long ā, not sīn.

## Worktree and filesystem safety

- Read `docs/development/worktree-lifecycle.md` before creating or removing a
  worktree.
- Use one Codex-managed worktree for one active issue. Start a separate Codex
  worktree or thread for parallel work; never create a worktree inside an
  existing checkout, including under `.runtime`.
- On Windows, keep the canonical clone at a short, non-synchronized path. The
  reference path for this workstation is `D:\Temp\Sabiqah`; cloud and Linux
  environments should use an equivalently short local path.
- Before removing a worktree, run the repository's generated-dependency cleanup
  in dry-run mode and then its explicit apply mode. Do not improvise an
  equivalent deletion command.
- Remove worktrees through Git only after verifying the exact path, clean state,
  and integration status. Retain the current Codex worktree for the app to
  manage.
- If the repository cleanup command or Git cleanup fails, stop and diagnose.
  Never use improvised recursive deletion, manual `.git/worktrees` deletion,
  link traversal, or ACL changes as a fallback.

## Infrastructure safety

- Treat architecture records as proposals until their status is Accepted.
- Use infrastructure as code for repeatable cloud changes.
- Run validation and a plan before applying infrastructure changes.
- Require explicit approval for production applies, identity changes, public
  access changes, destructive operations, and changes that expand trust.
- Prefer short-lived credentials, least-privilege roles, and workload identity.
- Never commit credentials or secret values.
- Record role purpose and policy intent, but not credentials or personal
  recovery information.

## Content governance

- Before changing a governed surface, read `docs/contracts/INDEX.md` and every
  contract selected for the changed paths by
  `docs/contracts/contracts.registry.json`. List the applicable contract IDs in
  the pull request.
- Follow `docs/architecture/content-governance.md` when acquiring, comparing,
  ingesting, reviewing, storing, or presenting scholarly content. For
  Al-Isabah translation work, follow the immutable upstream reference pinned
  by `docs/architecture/al-isabah-governance-compatibility.md`; Sabiqah does
  not govern translation execution.
- Treat public availability as provenance, not permission to reproduce, adapt,
  or redistribute an artifact.
- Apply the repository licenses by material, not by file location alone:
  Sabiqah software and code-adjacent implementation materials use PolyForm
  Noncommercial 1.0.0; any legacy Sabiqah-authored translations and
  intentionally published scholarly content use CC BY-NC-SA 4.0; canonical
  book repositories govern new translation and release terms; third-party
  materials retain their existing terms; private evidence is neither published
  nor licensed.
- Consult `NOTICE.md`, `CONTENT-LICENSE.md`, and the applicable per-book rights
  matrix before publishing content. Do not infer that a repository-level
  license covers third-party material or private evidence.
- Keep restricted research witnesses and private comparison evidence out of
  public repositories and deployment artifacts.
- Describe private downstream products generically in public artifacts. Never
  expose private system names, code, schemas, APIs, operational details, access
  information, or private evidence.
- Before storing workstation-only restricted evidence, read
  `docs/contracts/private-evidence-ingestion.md` and
  `docs/operations/private-evidence-ingestion.md`, then use the supported
  `pnpm evidence:preserve` command with the local `sabiqah-r2-dev` AWS profile.
  Never substitute a GitHub Actions or production credential, expose its
  values, or delete the source automatically.
- Submit content or correction proposals to a canonical book repository only
  through an explicit, reviewable manifest. The canonical repository owns
  acceptance, promotion, correction, and release; never silently overwrite
  canonical book content or mutate an immutable release.

## Visual design

Before changing a user-facing page, read
[`docs/development/design-guide.md`](docs/development/design-guide.md) and the
`presentation-quality` contract. Use the guide's shared typography, spacing,
bilingual patterns, and reference pages. Plan the visual hierarchy before
coding, then inspect rendered screenshots, critique the result against the
guide, and correct observed defects before delivery. Record visual findings
separately from automated test results; an agent's inspection is not independent
human approval. Preserve source text and rights disclosures while refining layout.

## Delivery

Use feature branches and pull requests after the repository bootstrap commit.
Do not bypass required checks or environment protections. Keep generated state,
local runtime data, and infrastructure state files out of Git.

For requested repository implementation, Codex owns the complete delivery
cycle by default. An open or draft pull request is an intermediate state, not
the normal handoff point. Unless a required human approval, protected
environment, or genuine external blocker remains, Codex must:

1. associate the work with an accurately scoped issue;
2. isolate the work on a feature branch or dedicated worktree and preserve
   unrelated changes;
3. run relevant verification and resolve in-scope failures;
4. commit intentionally, push, and open or update a non-draft pull request;
5. monitor required checks and reviews to a terminal state without weakening or
   bypassing a gate;
6. merge with a repository-supported method after all requirements pass;
7. confirm the issue closes through the merged pull request and that remote
   `main` contains the delivered change; and
8. remove merged task branches and worktrees when safe, then fast-forward a
   clean default-branch checkout and report any intentionally retained or
   blocked cleanup.

Full-cycle ownership does not authorize production deployment, release
publication, identity or trust expansion, destructive history changes, secret
handling outside established controls, or overwriting unrelated work. Those
actions continue to require their normal explicit approvals and safeguards.
