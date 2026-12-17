# Model Operations Domain Contract

Status: locked domain contract with live OOS request and Platform source
projection wiring; controlled runtime activation remains Security-gated and the
Console is not a profile, lifecycle, or security authority.

Surface mode: Compact Control Mode.

Model Operations is the Operation Workbench domain for operator-owned runtime
model settings, governed purpose-profile posture and caller-specific access
readiness. Models & routing and Purpose profiles share the existing Compact
Control surface. It does not replace the fixed Agent Runtime dock,
which reports provider health and source-backed active-runtime presence and
remains owned by `agent-console`.

The two surfaces connect only through explicit references. A runtime presence
may carry `modelProfileRef` and `modelProfileVersion`; Model Operations remains
the authority for resolving lifecycle, policy, access-plane, and
caller-eligibility truth for that reference. Agent Runtime must display missing,
stale, suspended, or blocked linkage without repairing or approving it.

## Operator Job

The operator uses Model Operations to answer:

- which governed profiles exist
- which profile lifecycle state is authoritative
- whether at least one registered caller can currently use a profile
- which caller, policy, access-plane, runtime, or security requirement prevents
  use
- which evidence is current, stale, or unavailable
- which owner controls the next required move

Operators configure admitted model, native effort and explicit fallback by
workflow through OOS. Platform remains the configuration and invocation owner.
The Console does not add an ad hoc session-model override or invoke a provider.
Purpose-profile policy and permissions retain their existing review workflow.

Models & routing retains the shared summary/actions overview, workflow register
and selected-route orientation. Models & connections opens the existing backend
and model controls, including Add / manage API connections. Choose permission
profile selects an existing profile for an AI capability. Review routing opens
the primary model, native effort and ordered fallbacks. History opens the searchable operation register.
Selecting a request opens its timeline and event details. Recovery controls use the
current operation state regardless of which event is selected. Restore settings
opens a separate revision comparison from Model setup. Focused editors retain draft guards and revision checks. Submitted
operations reveal their progress and account challenge without requiring the
operator to find a hidden panel. Explicit disconnected preview permits only
labelled read-only samples, without owner requests or receipts; configured-owner
failure never substitutes samples.

The registration dialog keeps selected-backend registration and health beside
the backend selector. Registered models, their search/count, and selected-model
inspection are scoped to that exact backend. Register model is an independent
discovery/manual-entry form; it does not share selection with model update or
removal. The overall registered-model count belongs in the main overview.

Purpose profiles, Workflow routing, and Registered models show the first visible
row until the operator selects a record. When paging keeps a deliberate
selection open, the detail panel identifies it as being on another page.
Verify and Remove apply to the exact name in the registered-model detail panel.

## Workbench Placement And Mode

Model Operations is an Operation Workbench domain. It uses Compact Control
Mode because its primary operator job is one governed-profile register with a
focused selected-profile dashboard.

The Workbench button opens Model Operations directly. The accepted entry is
not inline, not a global Console card, and not a separate cross-surface modal.

The domain has two stable surfaces:

1. Model Operations Control
2. Model Profile Dashboard

Model Operations opens Purpose profiles by default. The existing segmented
page selector places Purpose profiles first and Models & routing second;
switching away from unsaved routing retains the draft guard.

Local runtime inventory is a secondary inspector. It is not a peer primary
surface and is not mixed into governed profile truth.

## Authority Map

| Concern | Authority | Console posture |
| --- | --- | --- |
| Governed profile policy and canonical lifecycle | Platform Engineering model-profile registry | Read-only projection |
| Backend/model registration and runtime task settings | Platform model-management owner, coordinated by OOS | Verified operator intent, revisioned receipts and owner progress |
| Access-plane and provider-custody posture | Platform Engineering governed AI access plane | Read-only projection |
| Security acceptance and exception evidence | Security Architecture | Read-only projection |
| Registered consumer contract | Consumer owner plus workspace/platform contract | Read-only projection |
| Profile request workflow | Operator Orchestration Service | Server-authenticated request and review projection; no registry mutation |
| Delivery implementation state | Workspace Delivery ART | Linked work-state projection |
| Local provider inventory | Local runtime authority | Explicit non-governed exception-runtime projection |

The Console has no durable Model Operations business database. It may keep
ephemeral selection, filters, and dialog state. Profile records, requests,
reviews, runtime evidence, audit evidence, and receipts remain with their
owning authorities.

## Current Proven Truth

Live owner projections supply the current profile set, lifecycle, eligible
callers, admitted backends and revisioned model configuration. The canonical
purpose registry remains Platform Engineering's governed AI model profiles.
Invocation continues through the governed gateway after context and task
permission checks. Registration or a saved routing choice does not activate a
purpose profile or expand its caller, data or output permissions.

OOS proves caller-owned registration, native sign-in, configuration intent,
progress, controls and exact owner receipt/readback. Platform owns verified
model metadata, configuration history and provider-account custody. Epic 1313
requires exact-source Security acceptance and Platform commissioning before
this source extension can claim operating readiness.

## Read Model

Model Operations composes immutable projections instead of flattening them
into one loosely mutable record:

- profile policy projection
- registered-consumer projection
- access-plane projection
- runtime-control projection
- security-acceptance projection
- latest audit projection where available
- local exception-runtime projection where explicitly requested
- future request projection after OOS admits the workflow

Every projection declares authority, source version, freshness, and stale
behavior. Missing or stale evidence remains visible; it must not be converted
into ready state.

Invocation eligibility is caller-specific. It is derived from:

- profile lifecycle
- caller identity
- allowed purpose
- data scope
- output schema
- operator identity and approval
- access-plane readiness
- runtime resolution
- audit and egress controls
- current security acceptance

The UI must not expose one global `eligible` boolean when registered callers
have different results.

## Lifecycle And Derived State

Canonical profile lifecycle values are only:

- `active`
- `suspended`
- `retired`
- `exception`

`Blocked`, `Available`, `Stale`, and `Unknown` are derived readiness or
projection states. They are not additional profile lifecycle values.

The Control summary uses exclusive buckets in this order:

1. `Suspended` for lifecycle `suspended`
2. `Retired` for lifecycle `retired`
3. `Exception` for lifecycle `exception`
4. `Available` for lifecycle `active` with at least one eligible registered
   caller
5. `Blocked` for lifecycle `active` with no eligible registered caller

Caller-specific failures remain visible in the dashboard even when another
caller makes an active profile count as Available. Stale or contradictory
source projections raise the overall attention status instead of inventing a
sixth summary bucket.

## Model Operations Control

The primary surface uses the standard compact-control structure:

- summary cards: Available, Blocked, Suspended, Exception, Retired
- one overall workspace-status pill based on projection health
- `Request Profile`, enabled only when the exact OOS and Platform projections
  plus the verified Console operator session are current
- searchable Governed Profiles register
- lifecycle filter
- access-readiness filter
- provider/runtime-resolution filter
- selected-profile panel
- compact Governed access status summary

Register columns are:

- No. (position within the current results)
- Profile
- Lifecycle
- Availability
- Model selection
- Action

The register must not contain a prose `Decision` column.

The selected-profile panel shows stable orientation only:

- profile ID and purpose
- lifecycle
- runtime resolution
- registered caller count
- access readiness
- first-class `Open Profile` action

The compact Governed access row reports access readiness and activation posture.
Full gateway, audit, credential-owner and access-reason evidence remains in the
Profile Dashboard's Access Plane check. Local inventory opens as a secondary
inspector from the selected Ollama backend in Models & connections. Neither
Purpose profiles nor the Models & routing overview has a local-only shortcut. The inspector reads its existing authority projection
only while open and preserves unavailable versus empty states. The selected-profile
area uses content-aware scrolling so profile actions and access status remain
reachable without compressing panels.

## Model Profile Dashboard

The dashboard uses the shared large, balanced two-zone layout with
[primary-zone height](../teras-contract.md#dashboard-height). The left
column fits Profile overview and Permission checks up to the shared height
limit. At that limit it scrolls independently. The right column matches
its height. Changes to status, workflow count or reference length on the
right must not resize the dashboard. Keep the last inspection action
reachable by keyboard and retain the scroll position on return.
The blue Profile overview leads the left zone. It identifies the selected
profile, purpose and scope and offers View routing when available.
The five permission checks below it cover
the profile, workflows, access, runtime or activation conditions, and Security.
Inspect opens the reported facts and evidence. A failed check explains the next
step, including which restrictions must be handled by the workflow or service
maintainer.

Profile status leads the right zone. Its rail, text and badge communicate the
current condition. Use green for active, amber for suspended, red for blocked
and muted styling for retired. A profile with partial workflow access shows
Limited in the dashboard. This leaves the register's availability calculation
unchanged. Keep the recorded required action in the profile permission check
and individual blocker details in the workflow check. The workflow list and
Reference follow Profile status. Policy permission and provider health have
separate sources. A sample suspension does not establish current status.

Reference explains what the record covers and shows the evidence status.
Show Profile ID, Purpose code, Policy source, Source revision and Evidence
read directly in the shared fact table. Keep Inspect policy, Inspect activation
and Inspect evidence together with equal emphasis in the final action row.
Detailed records use Inspect runtime in place of Inspect activation. Keep
the findings visible in each inspector. Only secondary source details that
would crowd those findings belong in a disclosure.

Profile status is the only dashboard entry to Change profile policy. It opens
the existing request form with activation selected for a current suspended
profile and policy editing for an active one. If a separate restriction applies,
prioritize its resolution path. Retired profiles are read-only. A stale
or unknown policy must be refreshed before starting a change. Neither opening
a form nor submitting a request grants permission. Security decisions stay on
the original request in Manage Requests. Workflow registration, model selection
and provider configuration retain their existing controls.

## Local Exception Runtime

Local Ollama or similar inventory is labeled `Local Exception Runtime` and is
opened as a secondary inspector from Model Operations Control.

It may show locally observed models, endpoint posture, and bounded hardware
facts. It must not:

- call raw models governed profiles
- call local models approval candidates
- imply local availability grants caller eligibility
- display secrets or unrestricted backend output
- compete visually with governed profile posture

## Live Profile Requests

Recommendation posture is `extend`. No new control plane is approved.

The implemented workflow extends:

- Model Operations as the Console adapter
- OOS as the operator workflow API and request-state owner
- Platform Engineering as profile source and fulfillment owner
- Security Architecture as acceptance and exception authority
- Workspace Delivery ART as implementation work-state truth

The Console never writes the profile registry directly.

One transport-neutral request envelope supports these intents:

- create
- amend
- activate
- suspend
- retire
- exception

The shared envelope does not imply one executable lifecycle definition.
Request capture and ordinary human review are persisted OOS request-state
transitions by default. Durable execution is split into independently
versioned definition candidates under one `model.profile` family:

- profile fulfillment
- profile activation
- profile suspension
- profile retirement

Amendment routes to the specific fulfillment or activation definition whose
canonical effects change. Exception approval, expiry, and revocation remain
with the authority identified by the governing control, normally Security
Architecture for model security posture. A human review becomes an in-run
authority wait only when the admitted definition requires automatic
continuation, timeout, escalation, or correlated execution after the decision.

The primary `Request Profile` entry starts only `create`. Existing-profile
changes start from the selected profile dashboard.

A profile request captures:

- display name and intended purpose
- requesting owner
- registered caller identities and owners
- requested environments
- input data classification
- admitted context source
- required output-schema reference
- human-approval requirement
- operational expectations
- operator justification

Provider credentials, secrets, raw provider routes, and final provider/model
selection are not operator inputs. Canonical profile IDs and runtime selection
remain platform-owned.

The operator flow is two steps plus a result receipt:

1. Profile Intent
   - purpose, callers, data boundary, output contract, and environment intent
2. Review Request
   - derived gateway, identity, audit, egress, approval, runtime, and security
     requirements
3. Submission Result
   - request ID, status, routed owners, ART reference, and immutable receipt

The result is a post-submit receipt view, not a third editable workflow step.

## Request And Fulfillment State

Profile request review state is separate from fulfillment state and profile
lifecycle.

Review state:

- draft
- submitted
- under-review
- changes-required
- approved
- rejected
- withdrawn

Fulfillment state:

- not-started
- implementing
- applied
- failed

Profile lifecycle remains `active`, `suspended`, `retired`, or `exception`.

Request approval does not activate a profile. Applying an approved create
request normally creates a `suspended` profile. Activation is a separate
request and requires current access-plane, caller, identity, audit, egress,
runtime, and security evidence.

`changes-required` must identify the unmet requirement, responsible owner, and
next operator action. Mandatory access controls cannot be bypassed through a
generic workaround or accepted-risk label. A permitted exception requires a
Security Architecture decision, owner, scope, expiry or review date, and
durable evidence.

## Current Capability Cue

When the complete live configuration is absent or invalid, `Request Profile`
remains visible but disabled and muted. Its support dialog explains:

- which owner controls each request, fulfillment, acceptance, and source step
- which request, review, command, receipt, and reconciliation contracts are
  enforced
- that no profile or ART item was created

Disconnected preview must not open a fake request form, store a local request,
optimistically change profile posture, or manufacture a submission receipt.
Configured live failure does not fall back to fixtures.

Delivery acceptance requires:

- admitted request schema and workflow API
- OOS request-state projection
- Platform registry fulfillment adapter
- Security review route
- command, run, and receipt contract
- source-version reconciliation
- refreshed Console projection
- rollback behavior

## Persistence And Reconciliation

The Console stores no durable request or profile business state.

The live flow is:

1. Console submits a versioned request command to OOS.
2. OOS records request state and links delivery work where required.
3. Platform and Security review the request through their owning boundaries.
4. Once required approvals exist, OOS starts the specific admitted fulfillment,
   activation, suspension, or retirement definition when durable execution is
   required.
5. The definition changes the platform-owned registry or access-plane posture
   through its reviewable source-backed path.
6. OOS records the execution receipt and source version.
7. Model Operations refreshes the authoritative projections.
8. The backend projection supersedes optimistic or stale local state.

Completion requires the OOS receipt, Platform registry source version,
validation proof, Security evidence, and refreshed Console projection to
reconcile. Activation additionally requires access-plane and runtime evidence.

Rollback for an activated profile must support suspension, consumer disable,
provider-route revocation, and source-backed reconciliation. The Console may
request or display rollback posture; it does not execute privileged rollback
directly.

## Source Structure

Model Operations follows the same ownership grammar as other Workbench
domains:

```text
domain-workspaces/model-operations/
  index.ts
  read-model/
    fixtures/
    selectors/
    types/
    model-operations-read-model.ts
  work-model/
    profile-requests/
  live-runtime/
  server/
  presentation/
    workspace/
    surface/
    shared/
    dashboards/
      model-profile/
    dialogs/
      local-runtime/
      profile-inspector/
      request-support/
    workflows/
      profile-request/
```

The exact files follow real ownership grain. Empty folders, one-export barrels,
and speculative adapters are not created merely to mirror the tree.

The public `index.ts` exports only the workspace entry and domain contract.
Private read models, selectors, dashboard panels, dialogs, and fixtures stay
inside the domain. Presentation uses Teras primitives directly and adds no
local CSS unless a genuine missing visual capability is discussed and promoted
after approval.

Focused guards enforce the source tree, public boundary, authoritative
projection posture, primitive-only styling, cross-presentation ownership, and
typed metadata projection. Model Operations semantic tests are part of the
normal Console semantic suite.

## Cutover Disposition

The former Workbench placeholder and top-level `src/model-operations/` module
are removed. The active domain lives under
`src/domain-workspaces/model-operations/`, uses contract-backed structured
fixtures, and has no legacy/new toggle or comparison wrapper.

The fixed Agent Runtime dock remains the `agent-console` provider-health and
live-presence projection. Runtime entries may reference governed profiles but
must not expose, approve, or mutate profile lifecycle truth.

The cross-surface requirement is reference-based composition with strict
ownership: live presence stays in Agent Console, while governed profile truth
stays in Model Operations.

## Non-Goals

Model Operations must not:

- own agent conversations or prompts
- replace Agent Console
- own context admission or redaction
- replace CGG
- own workflow orchestration or call Temporal directly
- replace OOS
- deploy or host model runtimes
- own provider credentials or secret delivery
- grant Security acceptance
- mutate the Platform registry directly
- present a raw model name as governed access
- imply a suspended profile is usable
- present one caller's eligibility as universal profile eligibility
- fabricate request, activation, audit, history, or receipt truth

## Sources

- `../operation-workbench-contract.md`
- `../system-design.md`
- `../orchestration-boundary-contract.md`
- `../teras-contract.md`
- `platform-engineering/security/governed-ai-model-profiles.yaml`
- `platform-engineering/security/governed-ai-access-plane.yaml`
- `platform-engineering/security/governed-ai-runtime-assist-contract.yaml`
- `platform-engineering/docs/standards/governed-ai-access-model.md`
- `platform-engineering/docs/decisions/adr/ADR-012-governed-ai-access-plane-and-model-profiles.md`

## Console AI Capability and permission profile boundary

A Console AI Capability is a registered implementation with fixed caller, input and
output contracts. It is distinct from an ART Feature or authored business
workflow. Its base profile retains authority; named permission variants add
restrictions and cannot change task implementation. Creation, activation and
explicit selection are separate states. Selection shares the existing model
configuration revision, journal and recovery boundary. Source/runtime readiness
and provider health remain distinct.

The primary operator procedure is
[Model Operations](../model-operations-live-integration.md#permission-profiles-for-installed-ai-capabilities).
