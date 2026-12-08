# Credential register

This register contains credential metadata only. Secret values must never be
added to this file, Git, issues, pull requests, workflow logs, or chat.

| Credential name                                                                           | Scope                                                                                            | Secret location                                                                          | Owner                  | Review/rotation                                                                                        |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------ |
| Bootstrap operator                                                                        | Temporary Cloudflare account and Sabiqah zone setup                                              | Owner-controlled password manager or ephemeral session only                              | Account owner          | Revoke immediately after routine credentials are verified                                              |
| `CLOUDFLARE_API_TOKEN` (development)                                                      | Account-owned token; Workers R2 Storage Read; expires 2027-03-07                                 | GitHub `development` environment                                                         | Account owner          | Rotate before expiry or after suspected exposure                                                       |
| `CLOUDFLARE_API_TOKEN` (production)                                                       | Account-owned token; Workers R2 Storage Write; expires 2027-03-07                                | GitHub `production` environment                                                          | Account owner          | Rotate before expiry with an approved production change                                                |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (state)                                     | Account-owned R2 Object Read & Write on `sabiqah-infra-state` only; expires 2027-02-10           | GitHub `development` and `production` environment secrets                                | Account owner          | Review quarterly; rotate one environment at a time                                                     |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` (development publisher)                       | Account-owned R2 Object Read & Write on `sabiqah-assets-dev` only; expires 2027-02-10            | GitHub `development` environment                                                         | Application maintainer | Rotate quarterly or after suspected exposure                                                           |
| `sabiqah-r2-dev` (local acquisition publisher)                                            | Account-owned R2 Object Read & Write on `sabiqah-assets-dev` only; expires 2027-02-13            | Local AWS shared-credentials profile; recovery copy controlled by the account owner      | Application maintainer | Review quarterly; rotate before expiry or after suspected exposure                                     |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` (production publisher)                        | Account-owned R2 Object Read & Write on `sabiqah-assets-prod` only; expires 2027-02-10           | GitHub `production` environment                                                          | Application maintainer | Rotate quarterly with overlap and verification                                                         |
| `CLOUDFLARE_WORKER_API_TOKEN` (development deployer)                                      | Account-owned token; D1 Write and Workers Scripts Write; expires 2027-02-11                      | GitHub `development` environment secret                                                  | Application maintainer | Automated reminders begin 45 days before expiry; rotate with overlap and a verified development deploy |
| `OAUTH_GITHUB_CLIENT_ID` / `OAUTH_GITHUB_CLIENT_SECRET` (development)                     | GitHub OAuth app for reviewer enrollment and Decap callbacks below `https://dev.sabiqah.org/api` | GitHub `development` environment secrets                                                 | Account owner          | Review quarterly; rotate the client secret after suspected exposure or ownership changes               |
| `GITHUB_ISSUES_TOKEN` (development Worker secret; `SABIQA_GITHUB_ISSUES_TOKEN` in GitHub) | Fine-grained token limited to the Sabiqah repository; Issues write and Metadata read only        | GitHub `development` environment; installed as a Cloudflare Worker secret by deployment  | Application maintainer | Review quarterly; rotate before 2027-02-09 with overlap and verify one development selection report    |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` (development)                               | Turnstile enrollment widget authorized for `sabiqah.org` and its subdomains                      | GitHub `development` environment variable and secret                                     | Application maintainer | Review quarterly; rotate the secret after suspected exposure                                           |
| `INVITE_CODE_DIGEST` / `INVITE_CODE_PEPPER` (development)                                 | Verifies the normalized global beta invite without storing its plaintext in GitHub or Cloudflare | GitHub `development` environment secrets; plaintext code in the owner's password manager | Account owner          | Rotate when the invite boundary changes or the plaintext code spreads beyond the intended beta         |
| `SESSION_SECRET` (development)                                                            | Signs enrollment state and reviewer sessions                                                     | GitHub `development` environment secret                                                  | Application maintainer | Review quarterly; rotate only when invalidating all development sessions is intended                   |
| Validator                                                                                 | R2 object read/list on named asset buckets                                                       | Protected CI environment                                                                 | Application maintainer | Remove if unused; review quarterly                                                                     |

## December 2026 infrastructure credential recovery

On 2026-12-07 (America/New_York), the account owner replaced the expired
infrastructure credentials in both GitHub environments with account-owned tokens:

| Environment | Cloudflare token name         | Unchanged scope          | Access verification                                                   | No-drift plan                                                             |
| ----------- | ----------------------------- | ------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Development | `sabiqah-infra-plan-2026-12`  | Workers R2 Storage Read  | [Passed](https://github.com/yaqub0r/sabiqah/actions/runs/47976315809) | [No changes](https://github.com/yaqub0r/sabiqah/actions/runs/47976365437) |
| Production  | `sabiqah-infra-apply-2026-12` | Workers R2 Storage Write | [Passed](https://github.com/yaqub0r/sabiqah/actions/runs/47981351234) | [No changes](https://github.com/yaqub0r/sabiqah/actions/runs/47981354573) |

Both tokens expire on **2027-03-07 at 23:59:59 EST (UTC-05:00)**, as displayed
in Cloudflare. The machine-readable register uses that local calendar date,
`2027-03-07`, so date-based reminders do not overstate their remaining lifetime.

The access checks confirmed successful R2 bucket listing and denied account
membership listing (HTTP 403). Both plans used revision
`9140653ffcf537436356e852a4eb5ca37c8b1e44`; production retained its required owner
approval. No infrastructure changes were applied. The original tokens expired
on 2026-11-08 and were absent from the active token inventory at recovery; no
additional revocation was performed. Unrelated credentials retain their existing
expiry dates and scopes.

Recovery is tracked in [#168](https://github.com/yaqub0r/sabiqah/issues/168),
with development and production rotation records in
[#147](https://github.com/yaqub0r/sabiqah/issues/147) and
[#148](https://github.com/yaqub0r/sabiqah/issues/148). The overdue workflow had
posted issue reminders before deliberately failing its expiry alarm.
[#169](https://github.com/yaqub0r/sabiqah/pull/169) separated notification status
from that alarm. Email receipt remains unverified; a successful issue notification
must not be treated as proof of mailbox delivery. Follow the
[rotation runbook](../operations/credential-rotation.md) for delivery testing and
scheduled-workflow health checks.

## Rotation invariant

Create the replacement, verify it with the least privileged operation needed,
update the consuming environment, verify the consumer, and only then revoke the
old credential. Never leave two valid credentials active longer than the
rotation window.

Account-owned tokens do not currently expose zone-scoped DNS permissions in the
Cloudflare dashboard. Do not substitute a broad human user token merely to put
DNS in the same OpenTofu root; DNS stays owner-managed until a workload identity
can be constrained to `sabiqah.org`.

## Emergency revocation

If disclosure is suspected, revoke the credential first. Disable affected
workflows if attribution is unclear, inspect Cloudflare audit logs and GitHub
deployment history, replace the credential with narrower scope, and document
the incident without including secret values.
