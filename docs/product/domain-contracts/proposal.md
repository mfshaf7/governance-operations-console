# Proposal Domain Contract

Status: completed current-shape compact-control contract, not full-console
baseline approval.

Proposal owns idea/proposal control before work becomes Delivery, Prototype,
or parked/rejected posture. Repository and Portfolio are not route targets.

## Surface Purpose

The operator uses Proposal to capture, inspect, triage, disposition, and hand
off proposal records without pretending the console is the backend proposal
database.

Proposal is intentionally simpler than Delivery. It uses a compact focused
control modal, not a full-screen workspace, persistent left navigation,
Recent Activity panel, or persistent Agent Console.

## Ingress

Proposal has two ingress paths:

- direct console capture
- backend/API/agent/system-created proposal projection

Both paths must converge into one backend-owned proposal projection. The console
may show projection version/cursor, last update, and projection health. Until
OOS admits a realtime route, live wiring starts with refresh/polling rather
than SSE/websocket.

## Source Of Truth

`server/project-context.ts` is the read-only server entry point for explicitly
selected agent context. It reuses the existing typed, authenticated single-item
reader; it exposes no mutation or arbitrary URL resolution. This maintenance
extension remains unpublished pending composed review and activation.

Canonical Proposal state belongs to Workspace Proposals in OpenProject. OOS is
the only admitted mutation adapter. The Console reads typed OOS projections and
submits version-bound commands through same-origin server routes; it never
calls OpenProject from the browser or treats local state as canonical truth.

When `OOS_BASE_URL` is absent, the Console enters explicit disconnected preview
and uses synthetic fixtures plus prototype-local receipts. When an OOS endpoint
is configured but unavailable, the Console fails closed, shows an offline
source posture, disables writes, and does not fall back to fixtures.

## Capture limits

New Console proposals require a title and description. Both capture paths
count Unicode code points. The input limits are 120 and 4,096 respectively.
Each field shows usage and remaining space below the control. Replacing a
selection only consumes the available space. The server rejects excess input
and limits new submissions to 64 KiB. Recovery checks the exact original
request even when it predates these limits. Stored text stays intact.

## Projection Authority And Live Failover

Proposal source fields stay source-owned. Fields such as `backendRecordId`,
`recordVersion`, `projectionState`, `status`, route target, repository gate
state, owner, last projection update, and source evidence come from the Proposal
read model, OOS proposal projection, or a future admitted Proposal backend
projection. Workflow session code must not mutate those fields to simulate
triage, disposition, route, handoff, or implemented backend truth.

Live direct capture uses `POST /v1/ideas/capture`; the resulting Proposal is
refreshed through the versioned projection route before it is shown as
canonical. Disconnected preview may still create a prototype-local record, but
that record remains visibly local through `proposal://local/...`,
`recordVersion: "local-capture"`, and local projection posture.

In live mode, workflow steps submit `triage`, `disposition`, and `handoff`
commands to OOS with the canonical record ref, expected version, lifecycle
status, and current projection state. OOS projections and immutable history
events drive the Hub, progress cards, required move, and History posture. Local
drafts remain browser-local and lose write eligibility when their source
version is no longer current.

In disconnected preview, workflow steps may record prototype-local commands
and receipts. Those receipts may drive the same interface but must not be
presented as backend truth.
`projectProposalEffectiveRecords` is the single merge boundary for source
records, console captures, matching workflow receipts, and Repository gate
resolutions. Summary, filters, register rows, selected context, Details, Hub,
and workflow launchers consume those effective records. A receipt whose source
identity or version no longer matches the record remains audit evidence but
must not change current operator posture.
Each applied workflow receipt retains the structured applied payload and is
stored by Proposal record without overwriting earlier receipt evidence. Applied
workflow state may be reprojected from that receipt payload. Summary and History
must derive recorded outcomes from stored receipts, never from draft
`appliedAt` timestamps or mutable draft content alone.
Each prototype-local command must carry the source backend record id, source record version,
and source projection state it was based on so live wiring can reject stale or
conflicting writes instead of trusting UI state alone.
Autosaved local drafts and applied local receipts must preserve the same source
snapshot. If the source backend record id or source record version changes, or
if the projection becomes stale, offline, or errored, Proposal must show a
source-review posture and block further local apply actions until the operator
reviews the refreshed source.

Cross-operation outputs from disconnected preview remain local projection
packets:

- repository requests from Proposal repository gates stay under
  `operation-integrations/proposal-repository-request-projection.ts`
- Prototype entry packets from Proposal handoff stay under
  `operation-integrations/proposal-prototype-entry-projection.ts`
- Delivery entry packets from Proposal handoff stay under
  `operation-integrations/proposal-delivery-entry-projection.ts`

Those outputs use the shared schema-versioned packet envelope. Each output uses
a separate custody projection, and applied handoffs carry their producer
receipt reference. Those packets carry `authority: "prototype-local"` and
must not be presented as durable Repository, Prototype, Delivery,
lifecycle-transition, or OOS receipts. When OOS or the owning backend returns a
durable receipt or refreshed projection, the backend projection wins. The
local receipt or packet must then be removed, ignored, or reconciled against
the returned projection version. Live OOS Handoff prepares a canonical target
packet. For Delivery, send a request bound to that packet and source version.
The request waits in Delivery Intake for explicit acceptance. The sender
can withdraw while pending or review a decline and send again. The Console does not claim application until OOS
returns a target record and durable receipt. Prototype uses the separate reviewed
target-application path and requires its owner receipt. Neither target's
application marks the Proposal implemented.

For a prepared Prototype handoff, confirm the current application against
the original proposal, version and packet before enabling Start. Check
again at submission, including after preparing a new packet. An existing
review keeps its status action. A pending read, access denial, unavailable
response or mismatched identity keeps the write locked. Retry reads the
original status only. Closed records use their retained receipt and history.

Connected search covers the complete current proposal, including review
and decision notes, source and workflow labels and repository details.
History is inspected separately. Keep the confirmed page position across
gaps between IDs. Refresh from the beginning after a changed boundary.
For ordinary browsing, give the first page priority. Start totals after the
first reply or after 1.5 seconds if the list is slow. Keep totals mounted
when only status or page size changes. For search and source filters, use
one scan for rows and totals. Continue automatically across empty pages
until the selected window is full or the source ends. After filling the
first page, request only counts for the remaining scan. A failed count
cannot become a partial number. Changing the selection cancels old work.

Check ordinary visible rows every 15 seconds and filtered rows every 60
seconds. Pause list checks behind Inspect and Hub, and while hidden. Resume
when due. Only a confirmed unchanged read can reuse a prior page. Explicit
retries and writes request a fresh result. A pending repository confirmation
requires a new read even when the proposal revision is unchanged. Clear
protected results on access denial.

Record and History request pages of up to 100 visible events from one
opening. A conflict starts a fresh read. Never combine two openings.
The [Proposal read diagram](../proposal-live-integration.md#repository-requests-and-whole-console-reads)
shows how a private, rebuildable service summary serves the primary Console.
GET `/api/proposals?view=workspace` returns a revision, full lifecycle,
action and handoff counts, and at most two examples. Only the dedicated
Console caller may use the corresponding workflow service endpoint.

Focus merges ordered Proposal ranges with the other current sources.
Pulse separates reviews, pending repositories and interrupted confirmations.
Request only the visible actions, up to 100 at a time. Preserve search by
title, ID, source and move. The independent Repository requests list reads
up to 25 originals at once. For a textual search keep the full register
semantics. Lifecycle combines the selected route with the bounded journal,
matching repeated receipts only within that route. Detail and commands
always require the original source. Previous clients retain their digest
and priority endpoints during rollout.

Every overview and page rechecks source access. Bind displayed pages to the
summary revision. Any change to the selection or revision discards earlier
positions. Missing coverage stays explicit and cannot supply a complete
count or authorize a command. Keep protected responses out of browser storage.

If the Proposal source projection becomes stale, offline, or changes version
while a local draft or receipt exists, the UI must show stale, conflict, or
review-only posture before continuing. It must not apply a local receipt against
an unknown source version or render local handoff as source-routed backend truth.

Proposal summary cards use counts from the Proposal register read with the
current search and source filter. Total covers all states except Retired.
Review covers Captured, Triaged, and Ready to route. Waiting covers
proposals waiting on a repository or source decision. Each card selects the
corresponding register status. Disconnected preview counts its effective rows
using the same groups, including local capture and workflow outcomes.

## Primary Surfaces

Proposal Control uses:

- top overview zone with Proposal Summary and Capture Proposal
- searchable/filterable Proposal Register
- compact selected-record launcher
- Proposal Details modal
- Proposal Hub modal
- workflow session modals for Triage, Disposition, and Handoff
- Proposal History as a read-only archive route

The selected-record launcher is only orientation plus a first-class action to
open Proposal Hub. It must not become the hub itself.

Triage, Disposition, and Handoff show a content-sized confirmation panel at the
top of the right zone. Use the Teras rail treatment and a written status. Green
confirms the recorded result for that step. A ready draft, pending review, or
read-only view with missing details uses its own status. The Handoff summary
shows the recorded triage summary, decision, route rationale, destination, and
source. When the receiving workspace confirms the result, Handoff remains
available with the exact receiving record and the prepared notes available from
owner history. A capped note summary is labeled as an excerpt. The triage
summary and the Handoff notes fill their available reading or editing area.
Recorded Handoff and History notes use the shared dark readout treatment with
internal scrolling for long text.

## Source Structure

Proposal is a compact operation domain, but it uses the same ownership-layer
vocabulary as Delivery so future operation work does not invent a second source
model. Its public boundary exposes only the domain `index.ts`; implementation
files stay private under ownership folders:

- `presentation/workspace/`: Proposal modal shell, public wrapper, and
  operation-workbench contract helper
- `presentation/surface/`: Proposal Control composition, overview panel,
  register table, compact control controller hook, controller contract types,
  and surface display helpers
- `presentation/dialogs/capture/`: direct proposal capture modal
- `presentation/dialogs/details/`: read-only proposal record details modal
- `presentation/hub/`: selected proposal hub, hub home panels, hub status,
  current-move, history, route projection, hub types, and hub view model
- `presentation/workflows/session/`: workflow session controller, draft-state
  hook, session state projection, controller contract types, footer, progress
  panel, and workflow shell copy. The draft hook receives a receipt-recording
  callback; only the top control controller calls `local-runtime`.
- `presentation/workflows/steps/`: workflow step views for triage, disposition,
  handoff, and history, including step-local panels and step view models when a
  step has multiple coherent panel responsibilities
- `domain/`: canonical Proposal record, lifecycle, repository-gate, and
  transition concepts
- `work-model/`: workflow command, navigation, step, source-projection,
  triage, disposition, and handoff models
- `read-model/`: structured Proposal types, read-model entry, and fixture truth
  split by activities, scenarios, scenario coverage, summary, and workspace status
- `local-runtime/`: prototype-local subscription and command receipt adapter
- `live-runtime/`: browser-safe OOS contract projection, bounded polling,
  same-origin command client, and explicit live/disconnected runtime state
- `server/`: server-only OOS client, caller authentication, configuration,
  timeout, response validation, and Next route handlers

Proposal must not add implementation files at the domain root except the public
barrel. Proposal uses Teras primitives directly and must not keep placeholder
local CSS, raw `className` chrome, `styles.*`, or inline style objects.

Product-neutral cross-operation types and pure display projections live under
`src/domain-workspaces/operation-projections/`. Concrete Proposal-to-Repository,
Proposal-to-Prototype, and Proposal-to-Delivery custody adapters live under
`src/domain-workspaces/operation-integrations/`. Neither boundary is Proposal UI
internals, and cross-domain adapters must not sit loose in the
`domain-workspaces` root.

## Workflow

Proposal active workflow steps:

1. Triage
   - backend-aligned name
   - records one triage summary
   - does not choose route, repository gate, parking, rejection, acceptance, or
     handoff readiness
   - may use advisor assistance as draft-only support
2. Disposition
   - records outcome: `accepted`, `parked`, or `rejected`
   - source `parked` proposals remain revisitable through Disposition because
     OOS supports recording a new bounded decision from a parked proposal
   - accepted proposals select Delivery or Prototype route intent and
     repository requirement
   - combines the old decision and route split into one workflow step
   - does not create repositories, Product Portfolio entries, or publication
     packets, and does not perform handoff
3. Handoff
   - reviews already selected route and repository gate
   - records a version-bound prepared-handoff result through OOS in live mode
   - sends a prepared Delivery handoff to Intake for an explicit decision
     and keeps the stable application identity for recovery
   - records a clearly local receipt in disconnected preview
   - does not choose a new route or create/mutate a repository
   - opens the exact Repository request where a new repository is required.
     Return to Handoff requires the current confirmation receipt. The Console
     keeps Handoff draft notes during the round trip and reads the original
     proposal again before enabling submission.
   - offers Work Design and Intake History for the exact Delivery work after
     owner acknowledgement. The current Prototype handoff shows its reviewed
     pull request and opens the exact Studio entry after Studio confirms it.

An interrupted Capture retains the exact request for the verified operator in
the current Console browser tab. Reopening Proposals or refreshing the tab
recovers that input. Check the original Capture and reuse its request identity
when the owner finds no saved result. This recovery applies to submitted
captures. Unsent text is handled by the draft-loss guard.

For Proposal updates, show definite input rejection, a changed source, or an
unconfirmed outcome as distinct states. A source-version conflict retains
the submitted input for comparison. An interrupted update checks the original
owner record or target receipt before offering an exact repeat. Triage,
Disposition and Handoff always use the current owner admission rules.

History is available as read-only archive. It is not a progress step in the
Hub and does not advance workflow.

Workflow step modal bodies use `TerasZoneLayout variant="main-aside"` with
`TerasZone` as the direct children. Step-specific stacked content or
scroll regions belong inside a zone, not as a replacement for the zone
column itself. Read-only History keeps the timeline in the main zone and a
single event details panel in the aside zone. Selecting a timeline entry shows
its recorded notes and evidence in place.

## Route Targets

Allowed route targets:

- Delivery
- Prototype
- Parked

Repository is never a route target; repository is a gate, not a route target.
Prototype's explicit Studio choice uses current active Studio Inventory as
existing/resolved custody. No dedicated repository or repository request is
needed for incubation. Existing/new project repository choices remain; only
Delivery offers an editable no-repository choice. Studio visibility and separate
Landing/maturity/graduation boundaries apply. Historical decisions are not rewritten.
Repository is a gate selected during
Disposition and reviewed during Handoff. A proposal waiting on repository keeps
its selected Delivery or Prototype route while Handoff remains blocked.
The Handoff summary shows the recorded destination and source status. The
Handoff Gate reads one page of Repository Control results for the exact request,
shows the available creation or confirmation status, and opens that request for
resolution. Handoff keeps the notes draft hidden until Repository Control
confirms the request.

Delivery and Prototype handoff packets must carry source-custody
classification, not only route intent. The classification must identify
`existing-repo`, `new-repo-required`, `platform-internal`, or
`non-source-work`, plus owner, repo/source ref when applicable, repository gate
state, and rationale. Delivery ingress policy verifies that custody is resolved
before creating the Intake source, and Intake rechecks the projected custody
before Consume. Proposal must not present route selection as source-custody
truth when the repository gate is unresolved, and must not hand off to Delivery
while that gate is still unresolved.

Portfolio is not a Proposal route target. A product idea still routes to
Prototype or Delivery according to its work maturity. Portfolio publication is
available only after the result has durable product identity, ownership, and
applicable operating evidence; Proposal never creates a Portfolio entry or
publication candidate directly.

## Handoff Completion Boundary

Recording Handoff prepares the source packet. It does not by itself prove
target admission, target application, or Proposal completion.

- Proposal-to-Prototype handoff becomes applied only when a Prototype-owned
  application receipt creates the derived `proposal-routed` / `exploring`
  entry with Landing `captured`.
- Proposal-to-Delivery handoff becomes applied only when the OOS application
  receipt proves the created or reused Delivery target and the refreshed
  Proposal projection carries that target reference.
- Delivery Intake Consume is not part of Proposal Handoff. Consume failure is
  Delivery/Orchestration-owned and must not reopen Proposal.
- Validation that requires source correction keeps the action with Proposal.
  A technical target-adapter retry keeps Proposal waiting on the target rather
  than inventing a new Proposal decision.
- Applied target ingress leaves the Proposal lifecycle `accepted`. Proposal
  becomes `implemented` only after reconciled downstream completion evidence
  proves that the accepted idea was realized.

Prototype-local fixtures must model packet preparation and target application
as distinct receipts even when both are simulated in one local session.

## Repository Selection Meaning

Disposition records one source home for handoff, not an exhaustive list of
every repository that later work may involve. For Delivery, present this as
the **main implementation repository**. Delivery planning records each work
item's implementation repository separately; it may use another admitted
repository. Do not claim this selection automatically assigns every child.

For Prototype, present the choice as **incubation source home** and an existing
selection as **incubation repository**. Prototype Studio uses its existing
repository without requiring a dedicated project repository. This choice
does not create source or permanently assign the finished product's repository.
Landing and the later Delivery handoff retain their existing custody checks.
Disposition and Handoff must describe the same scope. Preserve canonical
repository modes, gate states, references and historical decisions.
Prototype needs Studio, an existing repository, or a new repository request
when Disposition is recorded. Handoff uses the recorded route and requires
resolved custody before preparing a Prototype target. Delivery may record a
no-repository route for genuine non-source work.

## States

Proposal must distinguish:

- captured
- triaged
- accepted
- parked
- rejected
- implemented
- source projected
- review only
- local receipt pending or recorded

Repository-gate blocking and target-adapter failure are handoff or transition
postures, not Proposal lifecycle states.

`implemented` or the compact `done` summary label is valid only when the source
Proposal projection reports `implemented` or a durable downstream completion
receipt has been reconciled into that source projection. A Prototype
application receipt or Delivery ingress receipt proves handoff application,
not Proposal implementation.

Long backend/read-model labels should live in filters, details, or body copy
instead of stretching compact pills.

## Persistence And Guards

Workflow edits autosave into parent-owned prototype-local session state.
Unchanged drafts may close directly. Autosaved but unapplied drafts use the
shared Teras draft-close guard. Completed/read-model-projected workflow steps
remain reviewable but read-only.

## Non-Goals

Proposal must not:

- mutate canonical proposal state outside the admitted OOS workflow
- directly create repositories
- classify Workspace Intake or promote active Workspace inventory
- directly create Product Portfolio entries or publication packets
- replace Delivery Intake
- perform Delivery planning
- become a persistent agent console
- add a left-nav workflow section model

## Sources

- `../architecture/README.md`
- `../operation-workbench-contract.md`
- `../system-design.md`
- `../teras-contract.md`
- `../implementation-audit.md`
