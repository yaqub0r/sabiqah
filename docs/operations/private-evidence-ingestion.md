# Private evidence ingestion runbook

Use this runbook for restricted evidence that exists only on an authorized
workstation. GitHub Actions remains the publisher for repository-reproducible
artifacts.

## One-time credential setup

1. In Cloudflare R2, create an account-owned API token named
   `sabiqah-local-acquisition-dev`.
2. Grant **Object Read & Write** only for `sabiqah-assets-dev`. Do not grant
   production, bucket administration, DNS, membership, or billing access.
3. Set an expiry and add its metadata to `ops/credential-expirations.json`.
4. Store the values in the standard AWS shared-credentials profile
   `sabiqah-r2-dev`. Never paste them into chat, source files, shell history, or
   GitHub.
5. Keep the one-time recovery copy in the account owner's approved password
   manager, then close the Cloudflare success page.

The AWS profile is a local plaintext credential file protected by the operating
system account; it is not a Codex-managed vault. Use the host credential store
instead if one is introduced later.

## Validate and preserve

First run the offline validation and deterministic packaging step:

```powershell
pnpm evidence:preserve --source "C:\path\to\evidence" --collection al-isabah --dry-run
```

Then upload and verify against development R2:

```powershell
pnpm evidence:preserve --source "C:\path\to\evidence" --collection al-isabah --account-id <cloudflare-account-id>
```

Success means the remote object was downloaded again and its SHA-256 digest
matched the deterministic local archive. The metadata-only receipt is written
below `.runtime/private-evidence/` and remains outside Git.

Routine command output excludes private storage addresses. The receipt contains
the address needed for recovery; retain it privately with an independent copy
of the archive. Do not paste receipts, inventories, or source paths into public
issues, CI logs, or pull requests.

## Import a content-addressed artifact cache

For the legacy recovery work tracked by
[#47](https://github.com/yaqub0r/sabiqah/issues/47), use a pinned inventory rather
than copying the entire cache. The adapter accepts only explicitly private
artifacts whose paths match their SHA-256 digests. It retains the original
inventory verbatim, including rights and provenance, and copies only its listed
members to a new staging directory. Unrelated cache files remain untouched.

```powershell
pnpm evidence:import-cache --manifest "C:\private\inventory.json" --expected-sha256 <inventory-sha256> --cache "C:\private\cache" --destination ".runtime/private-evidence/imported-cache" --acquired-at YYYY-MM-DD
pnpm evidence:preserve --source ".runtime/private-evidence/imported-cache" --collection al-isabah --dry-run
pnpm evidence:preserve --source ".runtime/private-evidence/imported-cache" --collection al-isabah --account-id <cloudflare-account-id>
```

Obtain the expected inventory digest from the pinned, trusted research snapshot.
The date describes assembly of this preservation set; it does not invent an
acquisition date for the original witnesses. The evidence identifier hashes the
envelope metadata, which includes the inventory digest and all member hashes.
Repeated imports with identical inputs produce identical identifiers and ZIPs.
Use a new staging destination for each import attempt.

The current contract stores one deterministic ZIP. The original SHA-256 member
paths remain inside that bundle; no separate loose-object namespace is created.
The preservation receipt pins the exact ZIP bytes. The source inventory itself
is an additional bundle member and remains private.

## Prove a fresh restore

Use the preservation receipt and a destination that does not exist:

```powershell
pnpm evidence:restore --receipt ".runtime/private-evidence/<evidence-id>.receipt.json" --destination ".runtime/private-evidence/restored-cache" --account-id <cloudflare-account-id>
```

The command always downloads from R2 using `sabiqah-r2-dev`; it cannot fall back
to the source cache or an existing local ZIP. It checks the archive against the
receipt, validates every extracted member's size and SHA-256, and, for imported
caches, checks every artifact against the original pinned inventory. Unsafe ZIP
paths, links, duplicate members, unexpected files, and non-development receipts
fail closed. Existing destinations are never merged or overwritten.

A successful restore writes a metadata-only receipt beside the new directory.
Keep both receipts and the inventory privately. A failed download or validation
does not certify a restore. Diagnose the failure and use a new destination if a
partial final directory remains after an interrupted filesystem operation.

## Retention and independent recovery

- The account owner retains the original cache, inventory, preservation receipt,
  and deterministic archive independently of R2. Keep the restored copy too
  when requested; completing a restore test never authorizes source deletion.
- R2 is an additional private copy, not the sole backup. The owner-controlled
  workstation copy is a separate storage location, but a second directory on
  the same disk does not provide protection against losing that workstation.
  Keep the existing separately managed backup of the original source, and
  include the inventory and recovery receipt in that backup. Synchronization
  alone is not proof of historical retention or a successful off-device restore.
- Retain preservation objects indefinitely unless the owner explicitly approves
  disposal or a documented rights requirement requires it. Do not apply blanket
  development-bucket cleanup or expiration rules to private evidence. This
  policy does not itself change bucket lifecycle configuration or object locks.
- The application maintainer verifies the private receipt and performs a fresh
  restore before retiring a workstation or changing storage, and at least
  annually while the collection is retained. Record dated outcomes privately;
  this runbook does not create a scheduled automation.
- Evidence stays outside application release manifests and deployment artifacts.
  The public reader uses its approved release namespaces and must never expose
  an arbitrary bucket-key download route for research evidence.

## Failure handling

- Manifest or inventory failure: repair the manifest or evidence directory;
  do not weaken validation.
- Existing-object mismatch: stop. Investigate provenance and choose a new
  evidence ID only when the inputs genuinely represent a different bundle.
- Authentication failure: verify the named profile and token status; do not
  substitute a production or administrator credential.
- Round-trip mismatch: treat the upload as unverified, retain local evidence,
  and investigate before retrying.

The command never removes the local source. Delete redundant local copies only
after verified preservation and an explicit cleanup decision.

## Rotation

Create and verify a replacement before revoking the current token. Run a dry
run and one idempotent remote verification with the replacement, update the
credential register dates, revoke the old token, and confirm it can no longer
access R2. If disclosure is suspected, revoke first and preserve audit evidence.
