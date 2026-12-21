# Repository Domain Contract

Status: completed current-shape compact-control contract, not full-console
baseline approval.

Repository owns repository admission, onboarding, blocked admission posture,
and operator review for governed repository lifecycle actions. OOS owns
lifecycle execution, replay, recovery, and receipts.

## Surface Purpose

The operator uses Repository to request new repositories, inspect repository
ownership and lifecycle, prepare onboarding, resolve repository gates, and
review guarded custody, provider archive, workspace retirement, and reversal
actions.

Repository is a focused control modal. It is not a Delivery fullscreen
workspace and not a Proposal-style workflow ladder.

The **Repositories** workspace has **Requests** and **Repositories** views. Repositories
shares Proposal's summary/action overview, register and selected-record launcher.
Requests has a register and selected context for canonical Proposal requirements.
Confirmation fields belong in its focused request dialog. Canonical Proposal and
Console attention navigation open that dialog at the exact request; repository
creation contains only creation actions.

Repository data and repository creation have separate status dialogs. The
summary counts current repository and workspace records and identifies partial
coverage. The register can retry a failed search or page without clearing a
current summary. On a temporary page failure, the register shows its last
verified rows as read-only. Retry reads the failed page again. A changed search
or filter starts at row 1. A denied read clears retained rows.

Requests shows the original Proposal ID and its next action. Inspect reads the
original request when opened. If confirmation is unconfirmed, use Check
confirmation. This reads the original Proposal before enabling another
confirmation. Recorded confirmations keep their repository link and notes
read-only. Return to Handoff opens the original Proposal.

Show the verified repository before the optional Proposal and receipt
references. Keep the readiness title and explanation together in an inline
tray with its check and onboarding controls. Follow with confirmation notes
and the final decision. For interrupted or completed confirmations, show
the saved repository and outcome before the related references.

In Repository History, select an event on the timeline to read its exact
evidence. Current registration and GitHub status have separate sections.
Retry affects the failed source and leaves other readable events in place.

The context panel distinguishes required work from available inspection. An
active registered repository shows registration complete and does not offer a
duplicate Intake action. A registration action explains that it reviews whether
a created or linked repository joins the managed workspace, its ownership and
checks; classification and active Inventory remain distinct owner decisions.
Unavailable actions show their reason. Creation capability cannot represent the
availability of custody, lifecycle or other independent owner operations.

For a live repository ready to register, **Continue onboarding in Registry** is the
primary action and repository inspection is secondary. The inspection dialog
offers the same canonical registration path, with identical source and capability
checks. If registration is unavailable, its reason remains visible; local
admission is neither a fallback nor a competing path. Local admission launch and
execution require explicitly disconnected preview mode, including when a previously
opened dialog outlives a mode change.

Registration uses Purpose, Testing and validation, and Security responsibility sections. Readable
repository types derive existing category/role pairs; checks and security remain
explicit choices. Shared Intake display labels replace raw validation codes.
The form collects known custody metadata and retained creation descriptions,
can read an active check owner's current plan through the existing bounded
Registry preparation, and exposes reviewed overrides in Advanced settings.
Limited profile role combinations and required direct-check bindings follow
the Intake policy. Missing input is explained, drafts are guarded, and preparation
preserves the separate classification/Inventory decisions. Owner-plan metadata
is contextual evidence, not a successful test result or source-owner readiness.

The creation form collects repository details and workspace association.
**Review creation** opens a separate confirmation dialog with the destination,
visibility, use, purpose, workspace identifier, applicable Proposal and GitHub
settings. **Edit details** preserves the draft. Show validation at its field
and reserve the footer for actions. The final **Create repository** action
confirms the reviewed settings and requires a written justification. Every
edit requires another review before submission. The server constructs the
settings from the same defaults displayed by the Console.

Standalone linking uses the same approval dialog as creation. The read-only
GitHub check shows **Checking…** inside **Check repository**. **Review link** shows the verified
repository, visibility, intended use and workspace identifier. Only **Verify
and link repository** submits the reviewed link and its note. A changed URL
clears prior verification and the note. Preserve the original request for a
status check if the result is uncertain. Proposal attachment keeps its own
confirmation that the repository was created for that request.
See [Link an existing GitHub repository](../repository-onboarding.md#link-an-existing-github-repository).

**Creation history** opens from Repository actions. Completed requests are
read-only. A correction needs a new review and reason. Resume keeps the
original approval and request identity. Guard unsaved edits and preserve
unconfirmed requests. See [approval scope and future permissions](../repository-provisioning-live-integration.md#approval-scope).

## Ingress

Repository ingress comes from:

- direct repository request draft
- Proposal repository-required gate
- existing repository registry projection
- retired or blocked repository records requiring inspection

Proposal may link to Repository when handoff is blocked by a repository gate.
The repository surface owns the repository-side resolution.

## Source Of Truth

Repository source truth belongs to the repository admission/control path and
eventual owner repo. The Console may display registry and OOS result projection,
but it must not pretend page-local state created or admitted a repository.

Repository has three bounded live OOS workflows. Existing-source linkage submits a
reviewed `link-existing` intent with immutable provider identity. New-source
provisioning submits a reviewed `provision-new` intent with a connected personal account or organization,
repository name, visibility, custody target, and the fixed baseline repository
settings. Both use same-origin server routes. The server constructs the
canonical request with current policy and provider credential-binding
references; OOS owns WGCF readiness, provider interaction, replay, recovery,
and the terminal receipt. A missing, rejected, stale, or malformed authority
result remains unavailable and never falls back to local Repository state.

Repository Control offers GitHub archive and unarchive. These require the
immutable provider identity, an active Workspace Registry record, the current
GitHub state and the configured owner connection. Retirement and restoration
open the existing Workspace Registry review for the verified registration.
Previous custody transfers remain in History. The Console server builds the
reviewed GitHub request and OOS owns the provider credential, evaluation,
application, readback, recovery and receipt. An exact successful custody
result can initialize the lifecycle ledger for an eligible first action.

Repository admission may produce the repo owner/ref needed by Delivery, Proposal,
Prototype, or another operation. It does not directly mutate Delivery ART
metadata. When Delivery needs the admitted repository as an `owner_repo` value,
the handoff goes through the Delivery Catalog Owner Repo add/link/sync workflow.
Open Delivery Catalog passes the exact active Workspace Registry record ID.
Catalog selects the matching value or opens the authorized add review. If
the active registration cannot be confirmed, the surface explains the read
failure or the missing eligible record. The same-origin Console adapter asks
OOS for a current WGCF repository-readiness reference when the canonical
Catalog projection does not already carry one, then submits the reviewed
Catalog mutation. OOS owns readiness evaluation and verification, Catalog
mutation, canonical readback, and the durable receipt. A missing, denied,
stale, malformed, or mismatched readiness result blocks the mutation without a
local-success fallback.

Catalog reconciliation remains separate from applying `owner_repo` to a live
Delivery work item. Execution Board initiates that later reviewed link command,
which binds the Catalog receipt, Delivery update, canonical readback, and
operator acceptance.

Successful provisioning projects the provider repository as ready for
Repository onboarding. Provisioning and Repository-local onboarding do not
classify the repository into Workspace Governance. After a physical repository
is ready, Repository may prepare a generic repository entrant packet for the
separate Workspace Intake classification workflow. An `admitted` intake
decision still does not add the repository to active `repos.yaml`; the
active-inventory promotion workflow owns that later governed change and
receipt.

For an installation-managed registration, the onboarding form explains the
current scope before collecting details. It covers a source-only project with
repository-owned checks and no separate security repository. The form keeps an
unsupported choice and explains the owner review required before submission.
The owner still validates the selected scope and source. For an approved
record, Review activation rechecks the exact Registry identity against current
eligibility and opens that promotion review.

From **Repositories**, `Continue onboarding in Registry` opens the exact
repository connection. `Review onboarding` in Workspace Registry collects the
repository purpose, source checks and security requirement, and opens the shared
Intake review with an OOS-derived source candidate. Inventory activation,
source access and Catalog use each have their own controls. Missing current
custody or capability disables entry. Owner read failures are shown in place. See
[`../workspace-intake-live-integration.md`](../workspace-intake-live-integration.md).

That same Intake preparation surface hosts the staged **Repository Owner Setup**
tool for proposed or admitted source-only Intake absent all Inventory. OOS owns
exact custody/eligibility,
finite trusted-control preparation, durable requests, credentials, source
execution/recovery, review and canonical readback. The Console selects the
actual project's evidence profile and optional CI, inspects inert source and
binds explicit decisions through same-origin APIs. Missing review controls use
the same finite plan: absent control files and digest-bound append-only AGENTS
review guidance only. Existing profile, application and independent control
bytes are preserved; incomplete independent review policy blocks for owner
review. No model, application authoring or active-owner source authority is
introduced by the adapter. Complete existing owner controls
use non-source checkout without a dummy PR. Setup grants neither admission nor
app/runtime acceptance; ordinary source consumers reject its separate purpose.
The primary procedure is [Repository owner setup](../repository-owner-setup.md).
Exact composed acceptance and browser operating proof remain pending.

Repository summary cards count the same projected records as the live register
under the current search and GitHub account filter. Total clears the status
filter. Ready to register, Registered, Needs attention, and Retired apply
their matching status filters. Disconnected preview counts its effective records after local
receipt overlays. OOS lifecycle state remains a separate authoritative
projection.

## Primary Surfaces

Repository Control uses:

- summary/status zone
- repository request ingress panel
- searchable/filterable register
- selected-record action panel
- admitted-repository handoff to exact Delivery Catalog reconciliation
- details/onboarding modal
- blocked admission inspection
- content-sized lifecycle dialog with action selection, confirmation and a verified result
- posture section details

The selected panel follows the compact control selected-panel pattern used by
Proposal and Repository. It fits content and ends with a bottom-right action.

### Repository review

Review and Inspect use the same domain-owned content composition inside their
existing dialogs. A distinct Repository details dialog title sits above one
neutral identity panel containing the repository name, its source purpose once,
the GitHub repository and its workspace repository name. The HTTPS GitHub link is
visibly underlined and opens in a separate browser tab with no opener access.
Current workspace registration and the existing
identity-bound GitHub observation remain separate facts; registration never
implies provider health, deployment readiness or Security approval. Unavailable
inventory is unknown, not unregistered. Retired records remain inspectable.

Neutral Current status and Manage repository panels use existing Teras patterns.
Manage repository retains the standard header with Repository actions as its
kicker; its controls are optional operations.
Each owner action sits beside its purpose and retains its existing eligibility
and callback. Open Delivery Catalog navigates the exact existing Catalog
reconciliation route; Manage Lifecycle opens the existing guarded lifecycle
workflow. Registration, local demonstration and blocked-request actions retain
their separate boundaries. History and return navigation remain in the footer.

**View setup record** in Manage repository opens a single read-only table
for the selected repository. Use the successful creation or link receipt's
completion time and the original GitHub name, visibility and identity. Show
only the checks for that action. Technical details contains the GitHub
repository ID, request ID and receipt ID. Do not offer the record without
matching evidence or derive setup from current registration or GitHub status.
Reopening starts with Technical details collapsed.

Repository details keeps registration, blockers and the latest GitHub
observation together. Keep registration versions and revisions with the
other repository references. When a GitHub check is needed, **Check GitHub
status** opens the GitHub section in Repository History for the same
identity. Opening the setup record makes no additional request.

## Source Structure

Repository uses the Operation Workbench `compact-control` profile.

Implementation ownership is:

- canonical repository record and lifecycle types in `domain`
- live result validation and browser state in `live-runtime`
- public boundary and entry shell in `presentation/workspace`
- control surface, overview, register, and surface view model in
  `presentation/surface`
- focused admission, custody, details, gate-resolution, history, lifecycle, and
  request dialogs
  in `presentation/dialogs`
- repository registry scenario truth in `read-model`
- read-model labels in `read-model/repository-workspace-labels.ts`
- fixture builders and workspace status in `read-model/fixtures`
- proposed, active, contract-derived, and retired scenario records in
  `read-model/fixtures/records`
- repository request draft and empty-state contract in
  `work-model/request/repository-request-model.ts`
- prototype-local runtime public commands in
  `local-runtime/repository-runtime.ts`
- prototype-local admission and gate-resolution command handling,
  model, and projection store in role-specific `local-runtime` files
- same-origin OOS request construction and route handling in `server`

Root-level implementation files, stale root CSS, and convenience internal
barrels are not part of the Repository source model.

Repository presentation uses Teras primitives directly. It must not keep local
CSS, `className`, or inline style paths for panel, tray, field, fact,
checklist, dialog, selected-panel, register, filter, table, or action chrome.

## Lifecycle And States

Repository must distinguish:

- requested
- ready for onboarding
- onboarding
- onboarded
- blocked
- retired

Blocked means the repository cannot be admitted or completed by the current
repo-control path. The UI must show what blocks admission and the owning next
surface/action. Retired records stay read-only and do not show active blocker
cards.

## Onboarding

Onboarding is a bounded multi-step workflow:

- review request and ownership
- run/admit onboarding checks
- show structured run events in a separate panel
- finish with a receipt/read-only result

The prototype-local admission review may retain a complete evidence receipt,
but it must leave the repository's canonical admission state unchanged. Only
current canonical Workspace Inventory may project a repository as admitted.
The run-events panel must use events emitted by the local runtime; it must not
manufacture waiting, ready, or completed log lines from current UI state.

The second step uses a back action, not a close-only path.

## Repository Lifecycle

The dialog fits its contents and uses the standard width. **On GitHub**
and **In this workspace** are separate groups. Choose an
available action to review its effect. Archive and unarchive preserve
registration. Retire and restore open the exact Registry record and preserve
the repository on GitHub. Workspace Registry supplies workspace status. The
identity-checked GitHub lookup supplies current provider status.

The review checks the current GitHub version and scans registration links.
The connected account must have archive access to this exact repository.
An account-wide grant or a different repository cannot authorize a change.
An unarchive must reverse the latest successful archive in the same history.
A failed check offers a read-only retry. Deferring a blocker records a
decision and leaves GitHub unchanged. Review
requires an approval note and explicit confirmation of the current facts.
Changes in the draft or source state invalidate that confirmation. Back
preserves input and the shared discard guard protects unsent edits. Pending
execution blocks duplicate submission. When a response is interrupted, Check
action status reads the retained original request, even after closing and
reopening the dialog. Retry is offered after the owner confirms it is allowed
and uses the original command identity.
The Result step displays only validated OOS decision, execution,
receipt, and audit truth. Live Repository History combines identity-bound
custody and provisioning receipts with the OOS lifecycle audit, preserving
their original attribution. Prototype-local setup receipts appear only in
disconnected preview. Missing local setup evidence never describes the state
of canonical Workspace registration. Unavailable owner reads remain explicit
partial coverage, while previously loaded evidence stays inspectable.

Creation/link receipts describe recorded actions, not current provider health.
History displays Workspace registration separately from a read-only GitHub
observation and the last recorded lifecycle state. Opening History or retrying
a failed provider read reuses the existing bounded lookup for that single
repository. The lookup must match the immutable provider repository ID before
its status can describe the selected record. Lifecycle audit reads are stored
state, not fresh provider probes. Earlier GitHub observations retain their
timestamp during refresh or failure and are not labelled current. Neither
observation changes admission, lifecycle action eligibility or owner authority.
There is no permanent refresh control. A temporary load failure replaces the
affected section body with a centered Retry state, then restores normal content
after success. Setup, permission and identity verification failures explain the
prerequisite instead of offering ineffective retries. A provider retry reloads
only the provider section; a History retry reloads failed retryable history
sources. Stored evidence is retained through both states. Timeline entries
deduplicate receipt identities; latest-per-action references
follow completion time rather than source array order.

Disconnected preview is read-only. A configured live failure, missing initial
OOS state, stale state, malformed result, or denied action remains explicit and
never falls back to the retired prototype-local request command. Retired
records remain inspectable and can enter only the guarded restore action.

## Proposal Gate Resolution

When a Proposal handoff is blocked by a repository requirement, Repository
must expose enough owner/ref/admission posture for the Proposal handoff to know
whether the gate is resolved after refresh/projection.

Gate resolution is a Repository-owned command outcome. It must produce an
idempotent Repository receipt carrying receipt id, source
version, proposal id, request ref, resolved owner/ref, result, and timestamp.
The cross-domain projection may publish that immutable receipt back to Proposal;
it must not create a resolution timestamp or synthesize resolution truth itself.

In configured live mode, Repository Control reads canonical Proposal requests
and successful retained OOS custody results. Its reviewed resolution operation
binds the exact source version and custody receipt, preserves Disposition, and
persists the typed acknowledgement in canonical Proposal state and history.
An interrupted history acknowledgement is visible and retryable from the same
persisted inputs after reload. The prototype-local receipt path remains limited
to disconnected preview; it cannot satisfy a live handoff gate. See
[`../repository-proposal-gate-live-integration.md`](../repository-proposal-gate-live-integration.md).

## Non-Goals

Repository must not:

- become a source-code editor
- own Proposal route decisions
- own Delivery planning
- own Delivery Catalog Owner Repo value add/link/sync
- classify Workspace Intake or promote active Workspace inventory
- show unrelated posture sections as active blockers
- use legacy inline comparison paths after final failover
- imply repository creation is complete without exact OOS and provider
  readback evidence
- call GitHub or WGCF directly from the browser or Console server; Catalog
  readiness is obtained through OOS
- expose provider credentials, construct provider authority in the browser, or
  treat a fixture record as current lifecycle state
- hard-delete a provider repository or workspace record
- treat custody linkage as Workspace Intake, active inventory, Catalog linkage,
  product admission, or repository provisioning
- treat successful provisioning as Workspace Intake, active inventory, Catalog
  linkage, product admission, or completed onboarding

## Sources

- `../operation-workbench-contract.md`
- `../system-design.md`
- `../teras-contract.md`
- `../repository-custody-live-integration.md`
- `../repository-provisioning-live-integration.md`
- `../repository-lifecycle-live-integration.md`


### Repository request navigation (2026-11-03)

Repository Control separates **Requests** from **Repositories**. Requests reads
canonical Proposal repository requirements, not provisioning receipt history.
Its attention count includes unresolved requirements and interrupted confirmation;
resolved requests remain inspectable in history and do not contribute to attention.
Loading, unavailable or stale source counts are unknown, never a successful zero.
Retained unavailable metadata is read-only. Exact attention/Handoff links open the
requested Proposal requirement; a missing target never silently selects another.
The existing reviewed OOS confirmation binds the exact Proposal version and verified
custody receipt. The Console does not auto-resolve requirements or change Disposition.


### Request fulfilment

Proposal decides whether to reuse existing work's repository or request a
repository for new work. The latter can be fulfilled in two reviewed ways:

- **Create new** opens the existing approved provisioning form, with the
  originating request filled automatically.
- **Already created** selects a known repository or accepts its GitHub root URL.
  A read-only OOS lookup resolves the immutable provider ID; the user never needs
  to find or type that ID. The operator confirms it was created for this request,
  reviews ownership, and approves the existing custody-link workflow. That
  workflow independently rereads provider identity and produces an attachment
  receipt; lookup metadata alone is not custody or request fulfilment.

Both paths bind the exact request through immutable `correlation.correlation_id`.
Standalone creation and unrelated receipts cannot directly confirm a request.
An explicit reviewed attachment records a new association and receipt; it does
not rewrite the original standalone or historical receipt. Provisioning
corrections keep `causation_id` for the failed creation and preserve their origin.

The form shows one method's fields at a time and preserves an attachment draft
when switching methods. After success, the verified repository is shown for
confirmation; a selector is needed only for multiple matching results. Final
Proposal confirmation remains explicit. Interrupted historical confirmation
keeps its exact original inputs and cannot silently select another repository.

OOS rejects fresh confirmation with an unbound or foreign receipt. The live
Proposal existing-owner selector uses current active Inventory with no fixture
fallback. Disconnected-preview fixtures retain their explicit scope.

Ingress inspection covers canonical Proposal API decisions and their adapter
origins, standalone creation, existing linkage, and Prototype/Delivery resolved
custody consumers. Only Proposal's decision currently feeds the live pending
requirement queue. Downstream custody consumption is not a separate creator.
