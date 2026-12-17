# Repository Lifecycle Live Integration

## Purpose

This is the primary Console instruction surface for reviewing and applying one
governed repository lifecycle action. The Console owns operator interaction and
strict result projection. OOS owns workflow execution, WGCF decision use,
current-state enforcement, replay, recovery, provider readback, receipts, and
audit history. Platform Engineering owns provider credentials and runtime
composition.

The workflow supports:

- workspace custody transfer
- provider archive and unarchive
- workspace record retirement and restore

It does not hard-delete a provider repository, classify Workspace Intake,
promote active inventory, update Delivery Catalog, or mutate downstream work.

## Modes

- `disconnected-preview`: the lifecycle audit is not live and all final actions
  are disabled.
- `live`: the Console reads OOS audit state and submits reviewed intents through
  same-origin server routes. A live failure never falls back to fixtures.

Normal runtime activation still requires the separately approved composed
operating and Security evidence. Source integration and bounded sandbox proof
do not claim stage or production readiness.

## Server Configuration

Provide values through the Platform-owned runtime environment. Never expose
them as `NEXT_PUBLIC_*` variables or commit concrete values.

| Variable | Required | Purpose |
| --- | --- | --- |
| `OOS_BASE_URL` | yes | OOS endpoint visible to the Console server. |
| `OOS_CALLER_SECRET` | yes | Caller credential for the Console application. |
| `GOVERNANCE_CONSOLE_OPERATOR_ID` | yes | Accountable operator identity used for approval and acceptance artifacts. |
| `REPOSITORY_LIFECYCLE_POLICY_PROFILE_URI` | yes | Current Workspace Governance lifecycle-policy reference. |
| `REPOSITORY_LIFECYCLE_POLICY_PROFILE_DIGEST` | yes | Digest binding for the lifecycle policy. |
| `REPOSITORY_LIFECYCLE_PROVIDER_CREDENTIAL_BINDING_URI` | provider actions | Platform-owned provider credential-binding reference. |
| `REPOSITORY_LIFECYCLE_PROVIDER_CREDENTIAL_BINDING_DIGEST` | provider actions | Digest binding for the provider credential receipt. |
| `OOS_CALLER_ID` | no | Defaults to `governance-operations-console`. |

The browser uses only `/api/repositories/lifecycle/...`. Caller credentials,
policy references, provider bindings, operator identity, request digests, and
reversal receipt selection remain on the server.

## Operator Flow

1. Open an admitted or retired Repository record and choose `Manage Lifecycle`.
2. Choose Archive or Unarchive under On GitHub. Review GitHub status separately
   from the Workspace Registry status. Choose Retire or Restore under In this
   workspace to open the exact Registry lifecycle review.
3. Review the selected GitHub repository, the effect and known impact. Record
   a response to blocking findings when present. Add the approval note and
   confirm the reviewed facts. Back preserves input and closing an unsent
   draft offers a choice to keep editing or discard it.
4. The Console server re-reads OOS audit state. An exact successful custody
   result can initialize the first eligible GitHub action.
5. OOS evaluates, applies, and reads back the outcome. The Console validates
   the repository identity and original command before displaying the result.
6. For an interrupted response, choose `Check action status` to read the exact
   original request. You can close and reopen Manage Lifecycle in Repository
   Control to retrieve it. Retry is available if the verified owner result
   permits it.
7. Use Repository History to inspect original actions and receipts, including
   prior custody transfers. Scroll to the end for more creation and linking
   records. The timeline combines these with lifecycle events by time. When a
   page adds events before the end or leaves too few rows to scroll, use
   **Continue history**. Retry a failed read or use **Refresh history** if the
   source changed. Losing access hides the affected receipts.

Repository History also includes retained provisioning and existing-source
linkage receipts bound to the repository's immutable provider identity. An
unavailable owner read is shown as partial history, while previously loaded
evidence remains visible. It must not be reported as no recorded history.
Lifecycle inspection stays available when execution is unavailable. Unverified
provider/workspace state is labelled explicitly; final execution requires both
the configured capability and current owner state, or the existing exact
successful-custody initialization path.

## Failure And Replay

- Missing server configuration keeps mutation unavailable.
- Missing immutable GitHub repository identity is rejected before OOS.
- Fixture state cannot initialize live lifecycle authority.
- Stale state, policy denial, credential failure, provider mismatch, malformed
  evidence, or missing reversal receipt remains explicit.
- Retrying the same reviewed intent uses the same request identity and may
  return `replayed: true`.
- Corrected intent receives a new request identity.
- The Console never calls GitHub or WGCF directly and never fabricates a
  lifecycle receipt.

## Source Landing And Runtime Activation

- Source landing evidence must bind the current pull-request head and the CI
  run that validated that exact revision.
- Merging the Console integration proves the product source is reviewable and
  buildable; it does not activate repository lifecycle mutation.
- The Console remains in `disconnected-preview` until the composed OOS, WGCF,
  Platform, and Security activation evidence is separately approved.
- Runtime activation must not be inferred from a merged pull request, a local
  sandbox result, or the presence of server configuration alone.

## Validation

Run:

```bash
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-strip-types --test tests/operation-runtime/repository-lifecycle-live-adapter.test.mjs
node scripts/guards/run-guards.mjs --domain repository
npm run check
```
