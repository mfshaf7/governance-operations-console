# Model Operations Live Integration

Status: implemented source boundary; runtime activation remains subject to the
exact Security decision and Platform composition.

## Operator Outcome

Model Operations exposes two jobs in the existing Compact Control surface.
**Models & routing** submits operator choices for admitted backend/model
registration, native effort, system defaults, per-workflow overrides and ordered
fallback. **Purpose profiles** uses one form for purpose and permission requests, followed
by a separate result dialog. OOS coordinates both workflows; Platform
owns configuration, verification, profile source and provider credentials.
Security acceptance and runtime activation remain with their existing owners.

Models & routing retains its existing accepted runtime binding. The Purpose registry, request history and explicit review boundary were
introduced under Epic 1332. The current automatic-preparation maintenance
extension remains unpublished pending operator review, exact composed Security
acceptance and Platform commissioning. Source alone is not activation.

## Models & Routing Procedure

The overview uses the same compact summary/actions, register and selected-item
layout as other controls. Connections, models and workflows fill one summary row.
**Models & connections**, **Choose permission profile** and **Review routing**
open focused controls. In Model setup, **Operation history** opens the searchable operation register.
Select an operation to see its timeline, newest first. Selecting an event changes
the event details only. Sign-in, retry, cancellation and reconciliation depend on
the current state of the original request. **Back to operations** keeps the filters
and page. While a request is pending, **View current operation** resumes inspection.
Use **Versions** in Saved settings to compare configurations before restoring.
Inspection remains available
when edits are blocked. Disconnected preview is explicitly
sample-only and cannot submit changes, connect accounts or create receipts.

### Reading permissions, routes and operations

**Permitted** describes the profile policy. Check verification in **Models
& connections** before relying on a model or its fallback. Search profiles
by name, purpose or calling integration. One integration can use multiple
tasks. Use **View routing** in the dashboard to inspect those tasks, or search
the routing register by workflow, primary model or provider.

In **Request Profile**, select the capability first. Work Design covers
context advice and work tree advice. This form selects no default task.
A profile name accepts 160 characters, its description 1,000, and its
justification 2,000. Each additional rule gets one line of up to 500
characters. The 20-rule total includes the registered expectations.
Leave the timeout blank to preserve the current setting. A replacement
accepts 1–300 seconds even when an existing policy has a higher value.

```mermaid
flowchart LR
  P[Purpose profiles] --> S[Permissions and calling integrations]
  S --> D[Profile dashboard]
  D --> T[View routing for this capability]
  D --> A[Prepare policy change]
  A --> B[Edit permitted inputs and limits]
  B --> I1[Check impact against the current policy]
  I1 -->|Current| I2[Review the policy change]
  I1 -->|Conflict| B
  I2 -->|Back to edit with draft| B
  I2 -->|Submit for review| Q
  R[Models and routing] --> T
  T --> C[Current configuration and health]
  C --> C1[Check current settings and keep draft]
  C1 -->|Success| C2[Show current version or a change warning]
  C1 -->|Failed| C3[Keep save disabled and offer retry]
  T --> N[Named connections when needed]
  R --> M[Models and connections]
  M --> I[Inspect runtime]
  I --> L[Ollama catalogue]
  M --> J[Registered models]
  R --> H[Operation history]
  H --> Y{Access and current file revision}
  Y -->|Changed or first read| Z[Verify file and recheck revision]
  Z -->|Valid| W[One verified journal]
  Y -->|Unchanged| W
  Z -->|Invalid or unavailable| F1[Show read failure and retry]
  Y -->|Denied| F2[Clear protected data and check access]
  F2 -->|Access restored| Y
  W --> U[One page of summaries by latest update]
  U -->|Page no longer valid| F3[Refresh first page]
  F3 --> Y
  U -->|Select| O[Read by original reference]
  R -->|Recover in progress| O
  O --> A1{Check access and revision again}
  A1 -->|Changed| Z
  A1 -->|Denied| F2
  A1 -->|Current| E[Selected original record and events]
  W -->|Authorized direct lookup| E
  E --> E1[Manual and automatic checks share a pending read by request ID]
  E1 --> A1
  R --> V[Versions]
  V --> X[Compare versions]
  X -->|Read selected version| X1{Version available and authorized}
  X1 -->|No| X2[Keep restore disabled and retry the selected version]
  X1 -->|Yes| X3[Compare against current settings]
  X3 -->|Registry access lost| X4[Discard comparison and reopen after access returns]
  X3 -->|Settings changed| X6[Hide stale comparison and block restore]
  X6 --> X7{Reload current settings}
  X7 -->|Failed| X6
  X7 -->|Current| V
  X3 -->|Difference and current settings| X5[Offer explicit restore]
  P --> Q[Manage Requests]
  P --> J1[Request Profile]
  J1 -->|Submit one request| Q
  Q --> F[Selected request and outcome]
  F -->|Awaiting review| F4[Review requested policy and any required Security decision]
  F -->|View request history| F5[Request events]
  F -->|Approved and View implementation selected| F6{Request and revision still match}
  F6 -->|Yes| F7[Implementation progress, verification and rollback when available]
  F6 -->|No| F8[Return to the request and read the latest revision]
```

**Inspect runtime** reads the selected Ollama catalogue. The displayed time
is when the Console received that list. A failed read offers a retry. Only
a successful empty catalogue means no models were reported. A model that
is already registered remains visible here and is excluded from discovery
for a new registration. Inspection never starts generation.

**Operation history** loads summaries only on opening the list. Search for
the displayed action, model, connection identifier or original request.
The most recently updated operation comes first. A changed page position
requires a new first page. Inspecting one operation reads its complete
original record. An unresolved operation is still recovered by reference
even if the list cannot load. **Check access again** verifies access after
a denial. When an operation was open, use **Check original request** to
retrieve it again. The Console drops a late reply from the previous access
session. A temporary read failure on a later page allows **Retry** at that
position. Use **Refresh first page** when a change invalidates the page.

**Check original request** reads the same request as the automatic status
check. While it runs, sign-in, cancellation and recovery actions wait for the
result. Checking never submits the command again.

**Manage Requests** shows the decision. For approved requests, choose
**View implementation** to see the operation and its history.

### Return from a profile

Close the profile dashboard with **Close** or Escape to return to the profile
register, the verified request, or the same capability in profile selection.
If the linked profile is missing, use **Back to profile selection** in the
workspace footer. **View routing** opens the linked workflows. Use **Back to
profile** in the workspace footer to return, even after choosing **All workflows**.

### Search and page registers

Numbering follows the current search and filters across pages. Changing a
search, filter, or page size restarts at the first row. Purpose profile counts
follow search, lifecycle and provider while the availability filters show
subsets of those counts. Workflow routing filters by saved setting, and the
model register stays scoped to the selected provider connection. The health
filter is available when that connection has several observed states.

Manage Requests searches by request name or reference with review and
implementation filters. History searches by model, connection identifier or
operation reference with an outcome filter. OOS applies the query before
paging the records owned by the authenticated caller. Find by reference
continues to open a specific original record. Use Retry for transient reads
and Refresh first page if a stored page no longer describes the source.

### Experimental API connections

Epic1363 extends the same Models & routing surface with a connection dialog,
using existing Teras controls. Its owner workflow is:

```mermaid
flowchart LR
  Manage[Manage API connections] --> Read{Read connections}
  Read -->|Current| Preset[Named API connection]
  Read -->|Initial failure| Retry[Retry connections]
  Read -->|Temporary refresh failure| Stale[Show last verified list and pause changes]
  Read -->|Access denied| Denied[Hide records and clear unsent key]
  Denied --> Check[Check access again]
  Check --> Read
  Stale --> Retry
  Retry --> Read
  Preset --> Facts[Review status, endpoint and model selection]
  Facts --> Key[Enter a new or replacement key]
  Facts -->|Saved connection| Backend
  Key --> Custody[Platform and Vault custody]
  Custody --> Backend[Register admitted backend]
  Backend --> Verify[Verify exact model and native controls]
  Verify --> Route[Review and save workflow routing]
  Key --> Unknown[Original operation read and reconciliation]
  Unknown --> Fence[Explicit disconnect fences uncertain writes]
  Facts --> Confirm{Review name, revision and model use}
  Confirm -->|Changed| Read
  Confirm -->|Disconnect| Clear[Clear the key and keep the connection]
  Confirm -->|Remove when unused| Remove[Retire the connection]
```

Claude, DeepSeek and GLM/Z.AI Standard API remain **Experimental — real-account
testing pending**. Maturity is independent of health or a successful model probe.
No eligible provider accounts are available for this qualification. The existing
Codex/Ollama controls, defaults, task overrides, fallbacks and history remain.

Open **Models & connections**, then choose **Add / manage API connections**.
Choose a saved connection to inspect its status and endpoint before replacing
a key, disconnecting or opening model registration. For a new connection,
choose the provider, check the endpoint, give the connection a short name and
enter its API key. Keys use a dedicated protected same-origin ingress
to Platform/Vault; they are never autosaved, included in advisor context, kept in
browser storage or passed through the generic model request journal. Closing or
changing connection clears unsent key material. Reload recovery uses the
original safe command or reference. After access was denied, check the
original operation explicitly once you regain access.

After an uncertain key write, check/reconcile the original operation. Never
automatically resubmit credentials. Check the name before confirming.
**Disconnect & clear key** keeps the connection and prevents an earlier
uncertain write from reactivating it. Reconnecting requires a new key.
**Remove connection** retires that connection permanently. Resolve model
and routing references first. If the connection changes during review or a registered model blocks
removal, return to the list and review the current record. An uncertain
operation retains its original identity. Configuration restoration never
restores provider keys or retired connections. Current state is read
separately from an original operation's historical receipt.

GLM uses exact manual model entry because this preset has no admitted catalogue
API. Verification may consume up to 4,096 output tokens and 60 seconds. Native
controls come from provider metadata or documented protocol capabilities;
unknown controls use Provider default. Absent cloud runtime versions/digests are
shown as not supplied by the provider. Saved settings never restore credentials
or admission for removed connections; the owner rejects those stale references.

The additional same-origin routes are GET `/connections`, POST
`/connections/commands`, POST `/connections/credentials`, GET
`/connections/operations/{command_id}` and POST `/connections/reconcile`, all
under `/api/model-operations/runtime`. They retain the existing verified-session
and same-origin mutation guards. OOS owns workflow authorization and Platform
owns durable connection state and receipts. Source alone does not activate them.

### Existing registration and routing

1. Open Model Operations, **Models & routing**. The Console reads current
   configuration and health through OOS. Open **Operation history** to load
   the first page. A pending request can be checked separately by reference.
   First registration needs no prior completed request or lifecycle receipt.
   The existing OOS connection and verified operator session are sufficient
   Console-side configuration.
2. Open **Models & connections**, then select and register an admitted backend. Where account sign-in is supported,
   choose **Connect account** and complete its native device challenge.
   The code is private operator metadata. Provider tokens stay in Platform
   custody and never enter Console configuration or browser storage.
3. The registered-model list shows only models on the selected backend, with
   its own search and count. Select a row to verify/update that registration or
   remove it; the owner checks route references before removal. To add a model,
   choose **Register model**, then **Discover models**, select an unregistered
   advertised model, then **Verify &
   register model**. Discovery is metadata. Registration completes after the
   Platform verification and receipt readback. GLM uses exact manual model entry
   in the same form. Adding a model does not change the selected registration.
4. Return to Models & routing, select **System default** or a workflow row and
   open **Review routing**. Choose a registered model or leave the selection
   unassigned. A workflow can also inherit settings. The form shows which
   model that would use. Source editors inherit the parent workflow's choice
   before the system default. An unassigned workflow sends nothing to a
   provider, even when a default exists. An unassigned default affects only
   workflows that use it. Profiles specify permissions and never supply a model.
   Native effort choices come from registered model metadata.
   Boolean thinking values remain booleans. Unsupported combinations cannot
   be saved. The system does not rank models or impose a provider preference.
5. Add up to four explicit fallbacks in the required order. Eligible fallback
   is limited to known pre-submission unavailability/busy. Ambiguous completion,
   policy, integrity and output failures stop with owner evidence.
6. Save reviewed settings. The request retains the observed configuration
   revision. Concurrent edits require reload and review; the Console never
   silently changes the original expected revision. Dirty drafts are protected
   on scope change, view change and workspace close.
7. Inspect progress and the actual owner outcome. After a lost acknowledgement,
   check or reconcile the original request. A known effect-free failure allows
   an explicit numbered retry. Unknown completion keeps the original owner
   command. Reload recovery retains only a request reference and reads the
   authenticated owner again. Paginated history is available independently.
8. Cancellation reports only the owner's confirmed outcome. To restore saved
   settings, use **Versions → Compare versions**, select a revision,
   then choose **Restore configuration**. Confirming creates a new revision.

The closed same-origin adapter routes are:

- GET /api/model-operations/runtime/registry
- GET /api/model-operations/runtime/catalogue?backend_id=...
- GET and POST /api/model-operations/runtime/requests
- GET /api/model-operations/runtime/requests/{request_id}
- POST /api/model-operations/runtime/requests/{request_id}/controls

Reads and writes require the verified operator session. The browser cannot
choose owner addresses, caller credentials, roles or policy permissions.
API keys use only the explicit transient ingress above. Server validation binds operator, request, command and
receipt digests, accepted historical readback, native login and terminal state.
Owner failure is unavailable without fixture substitution.

Existing Work Design, Refinement, Agent Console and source-authoring consumers
accept optional, strictly task-bound effective-selection evidence. Legacy
records remain readable. Task outputs, context admission, source-policy
bindings and operator acceptance retain their existing contracts.

## Server-Only Configuration

Configure the existing OOS connection and operator/session boundary:

- `OOS_BASE_URL`
- `OOS_CALLER_ID`
- `OOS_CALLER_SECRET`
- `GOVERNANCE_CONSOLE_OPERATOR_ID`
- `GOVERNANCE_CONSOLE_SESSION_PROJECTION_PATH`

For **Purpose profiles**, mount the accepted current Platform registry projection
as an operator-private regular file and set:

- `GOVERNANCE_CONSOLE_MODEL_PROFILE_SOURCE_PROJECTION_PATH`

First use requires no previous receipt or completed request. Registry and
request-path status never assert historical transaction completion. For
fulfillment verification, set `GOVERNANCE_CONSOLE_MODEL_PROFILE_REQUEST_HISTORY_ROOT`
to the Platform-published directory owned by the Console process, mode `0700`.
Each immutable `0600` regular file is named by the SHA-256 hex digest of the
UTF-8 request id plus `.json`. Its version-1
`platform-model-profile-request-evidence` bundle contains exactly
`schema_version`, `artifact_type`, `request_id`, `lifecycle_receipt`,
`merged_readback` and canonical `digest`. Nested artifacts retain their own
digests and original source snapshot. Missing selected history never falls
back to another request's evidence.

The older `GOVERNANCE_CONSOLE_MODEL_PROFILE_LIFECYCLE_RECEIPT_PATH` and
`GOVERNANCE_CONSOLE_MODEL_PROFILE_MERGED_READBACK_PATH` pair remains a bounded
compatibility input when no history root is selected. It proves only the exact
matching request and is unnecessary for registry loading. Reads retain the
512 KiB, ownership, privacy, no-symlink, digest, Platform actor and request /
revision / source-binding checks. Receipt URIs and browser input are never
followed as local paths. Partial live configuration never falls back to fixtures.

## Purpose Profile Console Path

1. Open Operation Workbench, then Model Operations.
2. Confirm the workspace status is `Current` and inspect the Platform-projected
   profile register.
3. Select `Request Profile`.
4. Select a **Console AI Capability** and enter the profile name, purpose and
   reason. Confirm the environment, permitted input and most sensitive data.
   The system supplies registered integration references.
5. Inspect technical details if needed. If setup is unavailable, retry the
   read. Integration maintainers with reviewed references can choose
   **Integration maintainer — explicit references**.
6. Submit the single form and read its separate recorded outcome.
7. Inspect the OOS receipt. `submitted` means the request entered review; it
   does not mean Platform fulfillment, Security acceptance, or activation.
8. Open **Manage Requests** and select the original request, or choose
   **Find by reference**, enter its reference and select **Read original request**. Inspect its complete intent,
   requirements, owner next move and receipt history. Register polling cannot
   replace the selected scope.
9. Choose the review action offered by current OOS state. Explicit approval
   and rejection require a reason. OOS records the decision reference and digest. Requested
   changes have typed requirements with owners and next moves. **Revise review details**
   reuses the original typed form and identity; saving is separate from
   resubmitting. Existing multiple-environment scope is displayed and retained.
   The same bound operator may submit and explicitly review its caller-owned
   request; Platform fulfillment uses a distinct caller.
10. After approval, choose **View implementation** to check source changes
    by Gary and the Platform result. Approval alone grants no credentials,
    model selection, Security acceptance or runtime access.
11. Once the change is applied, choose **Verify implementation**. Completion
    requires this request's original lifecycle receipt, merged readback and
    current OOS record. Its historical merged source is shown separately from
    today's registry; later changes cannot invalidate an earlier completed request.

The browser calls only the same-origin routes:

- `GET /api/model-operations`
- `POST /api/model-operations`
- `GET /api/model-operations/requests/{requestId}`
- `POST /api/model-operations/requests/{requestId}` (bounded operator review)
- `GET /api/model-operations/operating-projection/{requestId}`

The server holds OOS credentials, adds the verified operator identity, rereads
each listed request through its canonical source envelope, validates Platform
artifacts, and returns only browser-safe projections.

## Reconciliation And Completion

The operating projection returns `complete` only when all of these agree:

- the exact OOS request is approved and its fulfillment is applied;
- the OOS item read is current, ordered, caller-owned, and receipt-bound;
- the Platform lifecycle receipt names the request and pre-apply revision;
- the merged readback binds that lifecycle receipt and merged source revision;
- the historical source snapshot is byte-equivalent to its readback projection
  and policy digests match the lifecycle receipt's result source;
- the OOS fulfillment result version and receipt reference match Platform;
- `profile_lifecycle_changed` remains false in OOS;
- `console_mutation_authority` remains false.

## Failure And Recovery

### When a dialog cannot load

**Retry** repeats a read. **Check access again** repeats it after a sign-in
or permission problem. A failed read does not submit a change. Keep the
current request reference when the result of a submission is uncertain.

| Where the failure appears | What to do |
| --- | --- |
| API connections | Choose **Retry connections**. During a temporary outage, a previously loaded list stays visible with changes paused. A failed first read shows the error in place of the form. |
| API connections after a save | Keep the confirmed result. **Retry model register** checks model settings. **Retry connections** checks connection state. Neither resends a key. After a denial the Console hides connection details, clears unsent key material and keeps only the original reference for recovery. |
| Request purpose profile | Retry capability setup or the recorded setup list in the affected panel. A draft stays editable. For a failed reference lookup, retry that reference. |
| Change profile policy | Retry policy setup. This reads the current rules and submits no decision. |
| Manage Requests | Retry the selected request, policy and implementation status, or implementation verification where it failed. Checking a recorded outcome does not repeat a decision. |
| Local model runtime and Register model | Retry the inventory or discovery for the selected provider. An unavailable catalogue does not establish that the list is empty. |
| Versions | Retry the selected version. If routing access is lost, open Versions again after access returns. Review the comparison before restoring. Identical versions have nothing to restore. |

### Other interruptions

- In `disconnected-preview`, **Request Profile** opens an editable example.
  The preview labels the sample data and disables submission.
- `invalid` or `offline`: restore the missing OOS binding, verified Console
  session, or exact Platform artifacts, then refresh. Do not copy credentials
  into the browser or substitute fixture evidence.
- revision conflict: reread the OOS request and review the new authoritative
  revision before retrying.
- digest, privacy, source-version, replay, or owner conflict: replace the
  mounted evidence with a newly generated authoritative artifact. Do not edit
  an evidence file in place.
- partial create/submit: reuse the same request and idempotency identities; OOS
  returns the existing request or rejects conflicting input.
- lost create/submit acknowledgement: choose **Recover original request** or
  open its reference in Manage Requests. Submit a retained draft there; read
  an already submitted or fulfilled record as it is. Do not replace it.
- unknown review acknowledgement: retain the frozen command identity, time,
  expected revision and reviewed body. Read the original record or retry that
  exact action. A known rejection permits fresh review after canonical refresh;
  lost acknowledgement never silently changes the command or revision.
- unavailable current registry: disable new requests without inferring profile
  state. Manage Requests can still read an original record independently.
  Historical verification never uses today's registry as old completion evidence.

## Validation

Run:

```bash
npm run architecture:model-operations
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-strip-types --test --test-concurrency=1 tests/model-operations/*.test.mjs
npm run typecheck
npm run build
```

The focused tests cover current projection, exact request submission, source
envelope consumption, private artifact validation, reconciliation, and
fail-closed malformed or incomplete evidence.

## Purpose Profile Source Availability

Purpose profiles uses accepted current Platform source and the live OOS request
path. Missing history affects only verification of its selected request.
Missing current source disables new requests and never infers lifecycle or
pending-selection facts from a sample or old transaction. Models & routing
retains its independently admitted live configuration.

Sample purpose profiles remain available only in the explicit wholly
disconnected design preview, which is labelled as sample data rather than
current Platform state. Partial, stale or invalid profile artifacts continue
to fail closed under the existing verification path.

## Provider health and registration updates

Core Console availability is independent of AI provider availability. After core
startup, Platform checks registered connections on its existing observation
timer; Models & routing reads cached, expiring evidence. A current local metadata
check is not a successful inference. Account presence is explicitly labelled
connection unprobed; routine checks never start Codex or send project context.
The primary health column follows the actual configured workflow route.
The routing table, selected route, registration list and model details use
one health report and the same clock. The Console updates them when the
report or a recent success expires, without contacting the provider.
If a connection has no observation, there is no check time to display for it.

Select a registered model to inspect its accepted and observed runtime/digest.
Choose **Verify & update registration** to test the current advertised model and
accept a new registration revision only on success. This retains the model's
stable identity, routes and earlier evidence. Automatic checks never adopt drift,
choose defaults or change fallbacks. A failed/unknown check leaves configuration
controls available. Missing, invalid, expired or mismatched evidence is unknown.
Unknown command completion still reconciles its original owner operation.

This maintenance reuses the existing Compact Control, Teras table, metadata and
actions. Its [Security delta](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-10-30-provider-lifecycle.md) and normal Platform
acceptance remain required before runtime qualification.

Native visual qualification keeps the existing metadata pattern readable:
provider check time sits beneath provider status, model content is summarized as
changed/unchanged/unknown with full accepted/observed digests in the existing
metadata tooltip, and the original runtime values remain visible. The routing
form uses its existing bounded Field Stack scrolling so multiple fallback fields
retain their own space. No workflow, permission, verification or routing effect
changes in this presentation correction.

## Post-start connection and model evidence

Existing Models & routing distinguishes native connection metadata from actual
model success. The selected registration shows the last successful verification
or routed request with its original timestamp, receipt reference and recent/stale
label (15 minutes). A newer failure or changed registration keeps verification
required. No timestamped evidence means Verification needed, including legacy
registrations whose original receipts had no timestamp. Core startup and Console
reads do not dispatch inference or change model registration.

Landing Unit Decision: feature_single_landing_unit, operator-approved maintenance
`maintenance-provider-health-governance-operations-console-20261030`.

### Purpose profile requests and recovery

Purpose profiles shows what each Console AI Capability is allowed to do.
Select an availability count to filter the profile register. Use **Inspect**
to see permitted workflows, permission checks and retained evidence.
Provider health and successful invocations are checked separately.
In **Reference**, check the profile ID, purpose code, policy source and
revision. **Evidence read** is when the Console read the policy source.
Use **Inspect evidence** for the recorded event. A policy summary covers
profile changes only. Use **View routing** in Profile overview to open
**Models & routing** and inspect or choose model settings. Routing defaults
and overrides retain their existing enforcement.

To request a purpose profile, choose the registered workflow and describe its
purpose and usage. The system prepares its registered callers, admitted context
and output contract. Explicit technical setup remains available to integration
maintainers; recorded references must be reviewed for current applicability.
The form does not manufacture contract evidence. For approval or rejection, record your reason. The service binds the decision
evidence to that exact request revision.

Keep a pending submission open. If its response cannot be confirmed, use
**Check original request** or **Check request result** before another submission.
Use **Back To Register** to set an unsaved draft aside while the workspace is
open. Closing the workspace or switching tabs asks whether to discard it.
**Manage Requests** lists recorded requests. Inspect a row to see the decision,
implementation and event history. If you have the original submission
reference, use **Find by reference** in that register.
Only the original request ID is retained for browser recovery. Successful
readback clears that recovery reference. A failed source refresh disables
profile actions until **Retry** returns current authoritative evidence.

For an API provider, create a named connection, store its key, then use
**Continue to model registration** for that exact connection. Register the
connection if required, verify the desired model and choose workflow routing.
This does not change provider qualification: experimental presets still need
real-account verification before broader operating claims. API keys are never
included in profile drafts, browser recovery references or advisor input.


### Single-form request preparation

Open **Request Profile** and select the **Console AI capability**. On the left,
read what the capability can do and enter the name, purpose and reason. Add
review notes only when needed. On the right, confirm the environment, most
sensitive data and permitted input. Check the defaults before changing limits.
Open **Technical details** to inspect the supplied setup. Maintainers entering
references manually use **Technical setup** in the same form. Submit once.
Review and activation remain separate decisions.

The server reads the current Platform workflow setup. It supplies the responsible
repository, registered caller bindings and the output schema with its actual
owner digest. On submission, OOS admits the request context through the existing
CGG text-admission API and uses that returned artifact reference and digest in
the native profile request. Neither the browser nor an advisor invents those
coordinates. The normal form exposes these values through Technical details,
not required raw inputs. Workflow setup changes require an explicit refresh and
review before resubmission; changing providers does not invalidate unchanged
workflow setup.

A failed setup read shows Retry. A proven pre-create preparation rejection
keeps the same editable draft and ID. An uncertain transport or native operation
retains original-request recovery. The separate result dialog names the recorded
review and implementation states, links to the original request and does not
claim approval or activation. Pending requests cannot close or double-submit.

**Integration maintainer — explicit references** opens **Technical setup**
for an existing integration. This form cannot create an integration.
Revisions retain their original supporting references. Maintainers can edit
technical setup when the reviewed change requires it. Requested changes can be revised and submitted for review
through the existing native review actions.

Automatic preparation requires the separately accepted Platform metadata
producer and OOS preparation configuration. It is optional and disabled by
default until commissioning; unavailable preparation never substitutes samples.
Disconnected preview alone provides labelled sample choices and results with
all real submit/review/account/key effects disabled.

### Request history layout

**Manage Requests** lists requests on the left. Select one to see its details
and outcome on the right. While a decision is pending, review the requested
policy and any required Security acceptance beside the request. **View request
history** opens the request timeline. Use **Find by reference** to select a
request outside the current page.

For an approved policy request choose **View implementation**. This opens the
operation, its events and available verification or rollback actions together.
An approved request can still have a declined source change. Check both the
decision and the running state. If status cannot be read, **Retry** checks it
again without submitting a command. Return to the request if its revision
changed.

**Review action** starts at **Choose an action**. Only the existing native
transitions are offered. For approval or rejection, choose the action, enter
a reason and select **Record reviewed action**. OOS binds that decision to
the operator and request revision and generates the reference and SHA-256
digest. Security acceptance is a separate decision when required.
Successful commands show **Review recorded** and
the authoritative updated states/events. Unknown outcomes retain the original
frozen command and read/retry recovery. Implementation verification is available
when the original request is approved and applied.

Switching between review actions keeps drafted change requirements for the same
request. Return to **Request changes** to continue editing them. The recorded
decision uses the currently selected action's input.

Event names and UTC timestamps are readable; each event retains its original
summary, order, actor, exact timestamp, command, resulting states and receipt
reference/digest under **Event details**. A source with no history shows an
explicit empty state rather than an invented event. Technical details also retain
the original request and any recorded decision references. The modal uses the
standard scroll region and pinned return action; review and revision remain
disabled in the labelled disconnected design preview.

### Bounded history and retained outcomes maintenance

The Purpose profile register reads its current Platform source independently.
It does not enumerate profile requests on the 15-second register poll. Opening
Manage Requests loads 25 caller-scoped summaries through the existing OOS list
with `view=summary`. Previous and Next retain native cursors. Full current
evidence is read only for the selected request, including direct reference
lookup outside the visible page. Page failure offers Retry without clearing the
profile register or an independently loaded original request. Summary rows are
selection metadata, never mutation authority. The technical request form uses
the same bounded picker and reads the selected original before filling setup.

Changing records or reading another reference requires explicit discard when
review text, evidence or requested changes are unsaved. Merely typing a lookup
reference does not change the active review. Uncertain accepted commands retain
their original recovery path. Connection operations retain confirmed receipts
when later reads of the current state or model register fail temporarily.
The Console reports these failures separately and blocks edits until it can
confirm the current state. A permission denial clears the protected view.
After access returns, check the original request to see the outcome again.

The profile request service reuses its ordered summaries until the private
file revision changes. Reviewing a profile request still reads its current
source separately. Opening an approved request does not start an implementation
check. Opening **View implementation** reads the current status and checks the
request identifier and revision before offering actions. For operations, the
service checks the journal revision
before reusing verified records for a page or the selected detail. Changes
require verification of the entire file. Each write reads the current file
under its own lock. Neither list authorizes a write.

## Purpose-profile lifecycle maintenance

Open **Purpose profiles** and select **Open Profile Dashboard**.
Use **View routing** in Overview to inspect model routing. In **Profile status**,
choose **Change profile policy** to edit allowed inputs and operating limits.
Applying an amendment suspends the profile until activation is approved.
For a suspended profile, the same button selects **Activate profile**.
When access is blocked, follow the highlighted action in **Profile status**.
Inspect any failed permission check for
its requirements. Workflow and service restrictions need their respective
maintainers. For a Security decision, use **Manage Requests** to find the
original activation or exception request.

Choose the change, confirm data sensitivity and give a reason. **Check impact**
opens **Review the policy change** in place of the form. Check the affected
workflows and activation requirements. **Back to edit** keeps the draft.
Check impact again after edits or a change in the current policy.
Only **Submit for review** opens a request for review. The browser cannot execute commands, choose
a checkout or supply an arbitrary target or source digest.

History records approve/reject with its reason as a real OOS decision artifact.
Separate explicit Security acceptance appears only for activation/exception and
can be recorded only by an admitted operator. Approval, source implementation
and running verification remain separate. Platform implementation shows the
exact Gary PR/head, requires explicit human review/merge, and preserves original
operation recovery, real progress/events, unverified outcomes and exact receipt
rollback. Confirmed source application is not erased by a later runtime failure.
A rollback is itself reviewed source and cannot overwrite later policy drift.

**Applied at the time** describes the original request. Open its
implementation for the latest recorded result. A verified rollback shows
**Rolled back** with the restored state. Check Purpose profiles for current
permissions. If source was applied but the running policy could not be
confirmed, check it again or start a reviewed rollback. A valid configuration
does not prove that a provider can answer.

If a reply is lost, the Console checks that operation for up to two minutes.
It sends the action once. An unchanged earlier result cannot confirm a new
decision. If the outcome remains unknown, use **Check original operation**
before deciding how to continue. A changed request must be reopened.

All lifecycle mutations use existing Console session authorization and server
custody. Existing externally referenced review commands remain a recovery API,
not a form requirement. Source operation failures retain original identity;
read/retry does not silently create another request or decision. No advisor or
AI model can accept final review or Security decisions. Disconnected preview
labels source checks and mutation as unavailable rather than inventing effects.

The producer flags remain disabled pending paired source and composed runtime
acceptance. Qualify a disposable profile and interruption/negative paths after
landing; preserve current working profiles. Current source/browser conformance
is not evidence of live activation.

## Permission profiles for installed Console AI Capabilities

The maintenance preview extends the existing controls. A Console AI Capability is an
implemented integration such as Agent Console, Work Design or Refinement. It is
not an ART Feature or a user-authored workflow definition. Its guide explains
behavior, accepted input, returned output and where instructions are implemented.
Changing a request description or reviewer notes does not write those instructions.
A new capability requires implementation, tests and registration by its source
maintainer before it appears as a normal selectable integration.

An installed capability can have several named permission profiles. Create one
from its registered setup, set permitted-input rules and supported operating
limits, and submit it through the existing request/review/source path. The result
is suspended and unselected. Activation needs the separate Security decision.
Then use **Models & routing → Choose permission profile** to explicitly select its
active profile. The current model-configuration revision guards that selection;
progress, uncertain completion and recovery use the same original operation.
Selecting a profile does not register a model or change its reasoning effort.

The stable base profile still authorizes the capability's caller, admitted
context and response contract. The selected profile is an additional restriction.
Both policies must permit a request. Free-text data-scope notes document reviewed
policy; they do not author an access filter or new task instructions. Actual
context access remains enforced by the registered integration and CGG. Effective numeric limits cannot exceed the
base or provider ceilings. Managed requests never automatically retry a submitted
turn. Dedicated-account output uses a byte limit rather than a native token cap.
Model routing keeps the capability's stable task IDs. Effective selection and the
audit distinguish its base contract from the actually selected permission profile.
One captured configuration revision binds both policy selection and model routing;
replay after a configuration change cannot dispatch the original request again.

When review requests policy changes, use **Revise operating policy** on the same
request. It reads current source, checks impact, admits supporting context and
rebuilds the candidate before recording a revision. Prior Security acceptance is
cleared, and the revision must be resubmitted and reviewed. **Revise review
details** changes request wording only. Integration-reference changes cannot
silently discard a prepared candidate. Older manual requests remain readable,
but automatic implementation requires actual prepared policy rather than invented
references. Interrupted writes recover the same command and request identities.

Profile names and operating rules enter source review; request descriptions,
justifications, notes and private supporting context remain in operational
custody. Do not place project contents or secrets in published policy fields.
Loading is separate from unavailable or failed reads. Preview contains labelled
samples and cannot save selections, decisions or operating changes. These staged
extensions still require source review and exact composed operating acceptance.


### Review model choices and restore retained settings

The routing register shows the effective settings resolved by Platform.
Source-editor assistance can inherit from its source-authoring workflow.
The system default is listed separately from the managed workflows. Saved
fallbacks remain listed even when verification is due.

**Fallbacks with recent success** counts saved choices whose model passed a
verification or completed a request within the last 15 minutes. A later
failure, a changed registration or a lost connection disqualifies that
model. A matching Ollama catalogue or a verified account alone cannot
qualify it. An older success remains visible in the model details with its
original time. An expired report, a different configuration revision or a
missing or unknown fallback observation makes the count **Unknown**. A
confirmed zero means none of the saved choices currently qualify. The count
does not predict whether a particular request will succeed or change which
fallbacks the service tries.
If the readback is missing or belongs to a different configuration revision,
the Console marks inherited routing unavailable.

An installation with no registered models can still open Model Operations.
Register and verify a model under **Models & connections**, then assign it
under **Review routing**. Restoring a version with an empty selection also
leaves that choice unassigned. The comparison shows removed assignments.
If the service cannot confirm how it handles empty choices for this revision,
routing and restore are paused. Check the current settings after the upgrade.
A previously blocked request retains its original result. Start a new request
after assigning a model.

Use **Models & connections** to inspect the registered and observed runtime
versions. When they differ, use **Verify & update registration**. A saved
fallback can still need verification. Remove a model only after its saved
routing references have been changed; the removal dialog names the model
before submitting. A connection with registered models cannot be unregistered.

In **Review routing**, **Check current settings** keeps unsaved edits.
Wait for the version check before saving. Retry a failed check. If settings
have changed, review the new version before editing again. **Discard draft**
removes unsaved changes after confirmation.

Use **Operation history** to inspect a command's result. If a request's result
is uncertain, check the original reference before retrying. To restore prior
settings, open **Versions** and choose **Compare versions**. Select a retained revision
and review its routing, registration
and permission differences before choosing **Restore configuration**. Restoration records a new
revision. Historical configuration evidence stays available.

If someone changes settings during comparison, **Reload current settings**
and compare again. The outdated comparison disappears. Restore stays disabled
if the reload fails. If only the selected version failed to load, retry that
version. After access is restored, reopen **Versions** and select it again.
