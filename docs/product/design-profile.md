# Governance Operations Console Design Profile

Status: graduated baseline design profile.

### Desktop composition

Use the approved standard desktop composition for surface-by-surface design
reviews. Smaller desktop scaling is planned at the Console level. The shared
zoom design should preserve the composition, panel relationships and action
placement across workspaces.

### External links

Use the shared amber underline for external text links. Use dark amber on
light readout fields for contrast. Keyboard focus also outlines the link.

### Shared Delivery PI Planning — preview

PI Planning opens on PI overview from Delivery. Select a PI and, optionally, an
Epic to scope the dashboard. Planning attention links to the affected Epic,
Feature or work item. Delivery by iteration counts Feature delivery targets
and shows untargeted Features on their own row. Search the Epic register by
name or number, or filter it by planning status. Use View Features to open an
Epic's board.

In PI Planning, open Set up calendar and choose Create a new PI or an existing
PI that needs an iteration calendar. The Target PI Catalog offers Create PI
directly. For a new PI, the form proposes the next name for the chosen start
year. Choose the start date, number of iterations and length in whole days.
The default is five 14-day iterations. Review the calculated end date and the
full schedule before saving. OpenProject records the PI and iterations in
one change. The overview shows the current PI by date.

Catalog shows each saved iteration's linked PI, date range and usage count.
Older labels without dates stay visible with their recorded usage. PI Planning
uses dated iterations inside the selected PI's saved calendar for scheduling.
The Iteration register is read-only. Saving a PI calendar generates iterations
and sets PI dates. Use Edit in the Target PI register for PI details.

Click a day in the setup calendar to set the start. Month navigation and
Jump to iteration let you inspect the schedule before saving. The calendar
highlights the exact overlap with another PI. View calendar opens the saved
schedule from any planning view, with date ranges and counts of recorded
assignments for each dated iteration.

When adding dates to an existing PI, verify the cadence against the recorded
planning calendar first. The preview shows assignments that already use each
exact numbered iteration key and lists recorded labels outside the proposed
calendar. Existing assignments keep their original labels. Review open work
with an out-of-calendar assignment in Planning attention.

Summary counts follow the selected PI. The PI and Epic selectors keep their
place across planning views. Back to PI overview restores any explicit Epic
filter. Feature lanes represent delivery targets. Plan child work
opens the same plan filtered to the Feature's stories, defects and tasks. The
Work items view can show work across Features. Drag cards or use the iteration
selector. The top panel uses Execution's segmented control for the planning
view. The header gives each view a short description. The labeled PI and
Epic selectors sit beside the heading, within the board's width. Back stays in the board's lower-right corner. At narrower widths, the workspace
uses Execution's compact Delivery layout. Each planning column uses the
standard independent search and keeps its total visible while filtering.
Starting from Refinement or Execution opens the relevant Epic's Features.
If the selected PI needs dates, **Set up calendar** is available there.
Refinement records work preparation and offers Plan PI work after canonical
readback. Work with preparation complete can be planned while its iteration
is blank. Execution checks work-start eligibility separately. The workspace
summary and Execution show dated work only when the recorded assignment
matches its PI's current Catalog dates. Older labels remain visible as
recorded assignments.
A Feature shows its latest planned child iteration as a suggested target when
the child schedule is complete. Unscheduled children make that forecast
incomplete. Review prevents targeting a Feature earlier than its planned child
work and records a reason for later delivery when the child schedule is known. Keep the
review and discard actions with the draft in the board header. Use
the Delivery draft guard before leaving with unsaved changes.

Review the changed assignments together, grouped by Epic. Committed and Stretch
classify objectives. Individual planned items carry their own iteration.
Apply plan sends each approved Epic plan to OOS and confirms the resulting
assignments in OpenProject. If an Epic cannot be confirmed, the review reports
which Epic stopped and how many were already saved. Use the same accepted
command when retrying an uncertain outcome. Record in preview uses in-memory
state. Confirm placements in Execution before starting work.

### Execution Delivery Package panel — preview

Use Work Overview, What’s Blocking Progress, Next Action, Manage Package and
Recent Activity as section labels. Keep numeric counts in overview cards;
separate named work lists with package-scoped status-filtered browsing. Explain
that open work counts every descendant, while status summaries count stories,
defects and tasks. History browsing exposes inspection only. Blockers separate
statement, impact, resolution responsibility, agreed approach and review date;
missing dates are Not scheduled. Preserve original wording/rationale in details.
Next Action follows recorded status and closeout posture, never count-based
permission. Activity shows readable time with references in a disclosure.

The Execution repair retains this compact composition. Show recorded in-progress,
blocked and ready work in lifecycle metadata; label the open count as work items
because it covers all descendant levels. Replace the false Advisor attribution
with those observed facts. Primary work selection uses names and numbers, with
the same picker available from Work Tree. Source session, completion and package
reviews keep their original owner authority. Latest Loaded Activity explicitly
describes a bounded read rather than the whole timeline. Deferred work remains
reachable under Current; History stays locked. Family Map covers the same
packages using recorded membership or Unassigned. No completion/readiness gate
claim may be inferred from a status or a retired descendant.

Architecture Packet keeps technical approval separate from the saved Work Design
brief. Draft with named work and sectioned fields. Offer stored-text repair only
when a saved field cannot open in the form. Saved finalized diagrams reuse the
existing zoomable snapshot.
Completion and closeout evidence use ordinary notes and explicit result choices;
formatting is supplied by the adapter, while facts and approval stay operator
decisions. Closeout product selection reads registered identity/version and
responsibilities; unavailable reads show retry and never an empty success.

Control Board and Family Map retain the existing off-white grid canvas; Work Tree
retains its existing dark canvas. Scope those theme rules to the Control Board
workspace so shared panel/loading styles cannot override them through CSS load
order. This preserves the existing palette and board geometry.

Retain the established compact package rail, two-column lifecycle metadata,
inspection-section dividers, small signal cards and existing specialized action
buttons. The expanded replacement made of large titled panels was rejected;
it is not the approved direction. Keep package identity/posture above one internal
scroll area, with section content at natural height and scroll reset on package
selection. Use standard compact action-row/field-stack gaps between related
controls and existing metadata top offsets below the blocker card.

At narrower desktop widths, Execution uses one row of summary metrics and a
horizontal Delivery navigation row. The board and inspector remain side by
side, with horizontal lane scrolling and vertical detail scrolling. In smaller
or shorter windows they stack in one vertical scroll area so their controls
remain reachable. The horizontal navigation keeps the current section in view.

The existing Signal Item has an explicit full-text wrapping option for selected
Execution details and the package Audit Trail. Its default compact truncation
stays unchanged elsewhere. Wrapping retains the original card typography,
colors, labels and button placement; it does not introduce larger nested panels.
Long statements, reasons, event titles, times and receipt references remain
readable in this detail scope. Keep actual history pending/error/empty states
separate and retain every existing action/inspection route and read-only gate.
This compact repair is preview-only and awaits operator review.

### Refinement workspace layout — preview

Metadata Workbench uses the same viewport-width, filled-height shell and
single-region body as Build Tree, without a progress strip. Its handoff tree
fills the main zone; Selected Package and the existing handoff inspection action
move to the right zone for this step only. The field editor and advisor both
start expanded and have independent collapse controls. Neither silently hides
the other. The metadata field panel fits its actual content; the advisor owns the
remaining height with the shared usable minimum. Do not widen the field list or
cap the advisor to the old secondary slot. Long forms and short windows scroll
within the rail while preserving both sets of controls. Editors without actions
omit the empty footer track. Keep individual and shared editing, empty selection guidance,
review controls and saved drafts. Scroll the existing rail/tree regions
at shorter desktop heights; footer navigation remains fixed.

The work-item tree is a selector with short plain-text summaries, canonical item
numbers when available, explicit field-review counts, branch collapse and search.
Use the card-colored work type above the title and the amber recorded number on
the title line.
Search and Needs review retain matching ancestry and never change the selected
shared set. Hidden selections remain counted and can be cleared explicitly.
Full descriptions belong in Read work item, preserving headings, paragraphs,
lists, emphasis and code; source HTML is text and links permit only HTTP(S).
Reuse the Work Design Read full note viewer composition: one standard dialog
with a single Teras content tray and its native close control. Work-item content
keeps formatted headings and paragraphs inside that same frame; do not add
per-section cards, a second explanatory header or a separate footer action.
Do not truncate or rewrite the stored work description to make the tree fit.

One item and Multiple items describe the existing selection modes. Reuse the
Work Design structured Build Tree cards and controls, with stacked branches in
the narrower Refinement pane. Lock structure editing: no add, delete or title
inputs. Clicking an item shows its context on the right and reveals named fields
beneath it, ordered by review need. Clicking a field opens only its value editor,
guidance and scoped advisor. Do not add Choose field or Change field menus.
Fields are presentation details, never ART children or work-item counts. Shared
selection exposes common fields in one framed list above the same tree; changing
the selected set clears the active field until explicitly selected again.
Show Required/Optional, current values,
optional blanks and reviewed drafts distinctly. Mark reviewed records draft
review; it does not Apply. New edits revoke review, and invalid or unreviewed
edits cannot make the package ready. Shared controls use common allowed choices
and the strictest limit for the exact selection, excluding incompatible types.
Only explicit disconnected preview can show sample fields. While live fields
are being read, show loading instead. Idle renders and timestamp-only changes
must not produce another draft save or cycle the footer save indicator.

Hub, Readiness Review, Apply and History retain their own layout proportions and
package placement. Readiness's Apply Review Gate fits its content inside the
shared bounded scroll zone, matching Work Design's accepted gate pattern. Main
review and log panels keep their useful fill behavior. No metadata, permission,
advice, acceptance, apply or historical evidence semantics change.

### Work Design Build Tree workspace — preview

Build Tree shares Context Session's viewport-width, filled-height workspace shell
and single-region body. Omit the workflow progress strip here so the hierarchy,
selected draft details and discussion advisor use the available space. Keep the
existing framed tree and support rail, their internal scrolling, Structured/Inline
views and advisor controls. Back to Hub and Review Draft remain in the fixed
footer; changing the shell does not change review/apply gates, saved-work scope,
advisor permissions or read-only history. Hub, Review and Apply retain their own
existing layouts. This presentation change awaits preview review.

Context Handoff starts expanded in Structured Tree. Its explicit collapse choice
is independent of opening the draft editor/advisor and survives view switching
within the session. Draft Notes receive a generous viewport-aware minimum in the
selected-item editor and Inline Tree. The Structured Tree editor uses the shared
Teras field stack editor minimum. The support rail and tree own overflow in short
windows. Execution uses the same enlarged description height in inspection and editing.
Use card-colored type labels and amber recorded numbers. Numbered drafts keep
their draft sequence until a recorded work-item number is available.

In Work Design Review Draft, the operator review gate fits its content at the
top of the support column. Its enclosing shared scroll zone handles short-window
overflow; the panel does not stretch to match the snapshot column. Approval
controls, note entry and footer routing retain their existing behavior.
The Draft Review Packet fills the remaining main-column height. Its snapshot and
summary column stretch with it: the snapshot preview receives the extra image
space, while the brief/count summary keeps natural height above a filled Tree
Summary panel with its inspection action at the bottom. Do not shrink the outer
packet or leave unframed gaps between its inner panels. The separate operator
review gate remains content-sized. Snapshot, export, finalized brief and full
tree inspection remain available through their existing controls. Full Tree and
History show short row summaries and open one formatted notes reader at a time.
Read the selected saved draft or retained Work Design record in that reader.

Review Draft uses the same single-diagram preview, hover navigation and zoomable
viewer as Finalized Brief. Complete collection export is not a preview image.

Apply uses the existing busy action and inline loading indicator immediately on
submission. Keep the input/checklist/log visible. Group non-streamed backend work
under one processing step, append actual observed events, and show unconfirmed
outcomes with Check Apply Status. Receipt confirmation and current Delivery
summary are distinct; failed summary refresh must not erase successful Apply.

Use this same feedback discipline in Refinement and shared Platform operation
controls. Refinement distinguishes request acknowledgement, backend processing
and receipt/readback; planned operations are not observed completion events.
Keep original owner event timestamps when a receipt arrives or is reopened.
If historical step times were not retained, show that limitation rather than
stamping summary lines as runtime events. Publication and Delivery Closeout
reuse the shared busy treatment and lock workflow navigation while applying.

### Context Brief diagrams — approved preview batch

Keep the current Context Session canvas, right-hand brief/advisor rail and fixed
footer. A compact diagram selector and Add diagram/Diagram details actions sit
above the canvas. Views have independent names, descriptions, types and content;
reuse the existing canvas tools and shared fields/dialogs. Diagram details uses
one standard-sized form, with explicit duplicate/order/delete actions. Deletion
requires confirmation and cannot remove the last diagram. Readonly views retain
diagram navigation and inspection with mutation controls disabled.

Finalized Brief uses one retained-diagram preview headed Diagram N of M. A
translucent bar inside the image, at its bottom edge, shows the current name and
Previous/Next icon controls on hover or keyboard focus. Touch layouts keep the
bar visible. After navigation, the bar fades until the pointer moves or keyboard
interaction resumes. The expanded viewer uses the same image-overlay controls and retains
zoom; complete collection export stays separate from browsing. Single-image records do not show redundant navigation. Long handoff
notes use a bounded excerpt followed by a bottom-right Read full note action and a separate standard
scrolling read-only dialog that preserves paragraphs. The preview panel fits its
content within the parent scroll region, including at shorter desktop heights.

Finalize Brief reuses the complete review modal before and after confirmation.
Before confirmation show the current saved diagrams/note, draft identity and
pending checks with Finalize Brief in the footer. Do not label draft content as
locked or show old finalized snapshots in place of the new saved revision. The
same layout becomes read-only after finalization; evidence/history stay locked.
The compact Context note has a small expand icon inside the field’s upper-right corner, with text padding reserved beside it. Its large filled
editor shares the same controlled draft, limit and read-only state; closing it
retains edits, and named Save Session remains explicit.

The shared note explains the system across views. Saved/finalized versions cover
the entire collection, and exported review content includes every retained view.
View switching does not change architectural content or invalidate finalization.
Existing single-board records keep their exact historical data. An advisor can
only edit the bound selected view and explicitly requested local fields; its
scope and evidence remain visible. This batch awaits operator visual review.

### Model usability maintenance preview

The Model Profile Dashboard explains purpose, permitted workflows, policy
status and the next useful action before exposing evidence. Reuse the existing
Prototype dashboard's overview, balanced panels and technical disclosures;
retain Model's policy/permission semantics. Bounded Platform policy summaries
are identified explicitly and do not assert current model health, an invocation
audit or unreported data/output facts. Reference IDs stay inspectable.
The dashboard uses the shared large width and primary-zone height. Profile
overview and Permission checks set its height up to the shared limit. A
longer workflow list scrolls with the right column and leaves the left
column in place. Other dashboard sizing choices remain unchanged.
The profile dashboard uses Close or Escape to return to its opener.
Keep the header free of return buttons and omit a duplicate footer.
A return from linked workflow routing belongs in the workspace footer.
Keep the page switcher in the workspace header and filters in the register.

Purpose-profile forms retain the existing owner contract and later explicit
review, with one request page and owner-resolved workflow setup. The request and revision
forms use the large dialog with a filled height and the standard Teras scroll
region; actions remain pinned. Submission results retain their compact dialog.
The separate profile-policy change form uses standard width and content height;
its longer policy-edit states scroll within the shared viewport cap. Pending
and uncertain requests retain their original identity; failed refreshes cannot
remain current. Manage Requests groups original details and review into balanced panels.
The compact Request history dialog identifies the selected request and uses the
shared timeline. Review events show their review state and implementation events
show their implementation state. Each expanded event uses compact metadata for
recorded facts and receipts. Reference lookup is secondary,
and review actions begin with an explicit unselected choice. History uses bounded
summary pages and lazy selected evidence; record/reference switches protect dirty
review input. Confirmed connection outcomes remain separate from failed later reads. All scrolling uses
the standard Teras content region. The accumulated batch stays in preview for operator review.

### Console AI Capability profile maintenance preview

Keep **Request Profile** for creating a request. The existing request-management
entry and dialog use **Manage Requests**, since they include review, revision,
approval and implementation progress. History continues to mean an individual
request's event timeline; no additional action button is introduced.

Use **Console AI Capability** as the visible field label, with helper text
“Choose the AI function this permission profile applies to.” This names a
registered function configurable through Model Operations; it does not imply
a dedicated chat interface, Console invocation path or current runtime readiness.
Use this term for the existing implemented integration, not workflow template
or ART Feature. The request retains one form and the separate result dialog. It
shows source-backed behavior/input/output/instruction guidance, then review
wording and the shared operating-policy fields. Profiles stay suspended and
unselected until later explicit steps. Technical integration references remain a
maintainer path and cannot masquerade as implemented capability code.
The same shared policy fields serve original requests and policy revisions;
existing profile-change dialogs keep their approved content-sized layout.
Permission selection reuses a standard content-sized dialog with a guarded draft,
current saved choice and normal original-operation progress. No selection is
made by opening a form. Inactive profiles cannot be submitted as active choices.
Loading shows the shared skeleton without transient blocked/unavailable badges.

### Proposal usability maintenance preview

Preserve the compact register/selected-panel composition and existing
Triage, Disposition, Handoff and read-only History layouts. Reuse Teras fields,
loading states, technical disclosure and pending/result dialogs. Plain task
language leads; source identity and evidence remain inspectable. Overview
counts explicitly describe the current page, with the full backlog total
separate. Paging does not turn summaries into submission authority. Form text
limits match the owner command contract and never truncate an existing draft.
The preview requires operator visual review before publication.

Proposal pagination uses a separate register footer with comfortable button
height and spacing. The table owns its scroll area; navigation stays visible.
Show the current page and displayed range, with row numbers continuing across
pages of the current search. Sparse continuation pages count actual results,
not an assumed full page size. Filtering and first-page refresh reset numbering.

### Proposal Studio incubation preview

Post-baseline maintenance reuses Disposition's choice group, source panel,
guidance tray and shared fields. Studio is the first Prototype source-home choice,
with concise guidance that a separate product repository can wait. Its selected
tray explains incubation, real Inventory availability and source visibility.
No extra wizard or duplicated repository form. Delivery retains its choices;
Handoff uses the same meaning and shows request navigation only for actual requests.

Repository/Prototype coherence maintenance replaces Landing's ignored source-home
selector with the authoritative source readout and scope explanation. Existing
source and reference-only postures stay available through their admitted ingress;
Landing does not silently transfer custody. Repository creation, attachment and
registration disclose the current source-setup limits while preserving visibility.
Application-check editing starts only after the existing owner preparation read
confirms eligibility. Loading, denied and transient-failure states precede the
editable form; original pending work and its recovery identities are retained.

This file originated as the Prototype Studio design profile. The active visual
and structural rules live in the normalized contract set:

- [`system-design.md`](system-design.md)
- [`operation-workbench-contract.md`](operation-workbench-contract.md)
- [`teras-contract.md`](teras-contract.md)
- [`domain-contracts/`](domain-contracts/README.md)
- [`surface-contracts/`](surface-contracts/README.md)

### Register pagination visual maintenance

The shared footer keeps its compact range on the left and Rows per page 25/50/100
beside Previous/Next on the right. Default 25 is consistent across registers and
nested request histories; native transport chunk sizes remain separate. The size
selector uses the existing portal select control and primitive-owned sizing,
with wrapping at narrow footer widths. Size changes reset the first page and
vertical table scroll, retaining filters, separate originals and review drafts.

Model configuration registers and Orchestration Definitions retain their existing
columns and page complete configuration snapshots using the shared footer.
Repository Requests follows the native Proposal collection independently of its
overview. Nested request histories reuse footer controls while preserving their
native continuation, selected original, unsaved review and pending-request guards.

Pagination reuses Proposal’s compact record metadata text for range, empty and
pending labels. It must not inherit the page-body font size. Keep the existing
register frame and comfortable footer spacing without an additional divider.
Numeric summary cards retain their existing design; unavailable totals use an
em dash with an explanation rather than long status phrases in the value slot.
Repository and Prototype summaries retain their independent overview scope;
register search and page navigation do not redefine their totals. Execution
status and Family Map columns keep natural card heights with independent compact
search fields beneath their headings. Counts retain the unfiltered total.
Intake shows readable source and receipt labels, keeping exact references and
read failures in technical disclosure. A compact notice preserves visibility of
unverified source history without repeating large diagnostic cards above rows.
Environment source headers and registers share a bounded main region; existing
request and operation history remains reachable in the outer scroll region.

Verify actual long descriptions, pending/empty/ready states and the full footer
at the supported desktop viewport sizes. Successful paging actions and absence
of JavaScript errors alone do not establish visual conformance.

## Visual Direction

The console is a calm operator control surface for governance work. It should
feel precise, dense enough for repeated operator use, and clearly structured
around decisions, status, records, and receipts.

It is not a marketing page, generic admin template, decorative dashboard, or
single-domain Delivery clone.

## Shared Visual System

### Clear responsibility terminology

Operator-approved Console wording distinguishes the entity being referenced:

| Meaning | Display wording |
| --- | --- |
| GitHub repository namespace | GitHub account or organization |
| Repository identity associated with workspace custody | Workspace repository |
| Delivery source repository and its Catalog field | Implementation repository |
| Repository review controls and verification preparation | Repository setup |
| Repository supplying validation or Security records | Repository with the checks; Security repository |
| Component executing an operation | Execution component or workflow service |
| Component or person responsible for a blocker | Resolution responsibility |
| Human follow-up assignment | Responsible person or team |

Forms, registers, modal headings, filters, statuses, loading/error guidance and
read-only inspectors use the appropriate contextual term. Repository references
must not be presented as a question asking for a person. Exact original evidence,
field keys, permission claims and protocol identifiers remain unchanged.
Delivery renders the canonical Owner Repo field as Implementation repository;
it never rewrites the source field or mutation key. The primary account display
uses Workspace approver for the existing Workspace owner authority claim;
the verified claim, role checks and trust posture retain their exact values.
No translation grants access, admission, approval or execution capability.

### Repository review readability preview

The operator approved reorganizing Review Repository around identity, current
status, recorded evidence and understandable actions. A distinct Repository
details modal title sits above one neutral identity panel grouping repository
name, purpose and the GitHub/owner metadata. The GitHub link uses the existing blue information tone, underlining and
an external-link marker and opens in a separate tab. Purpose appears once.
Neutral paired status/action panels
replace competing green panels. Registration and GitHub observation have
separate labels and retain unavailable/retained state. Original checks and
runtime/Security references use shared technical disclosure, with the existing
record inspectors still available. Action explanations sit beside the controls;
History and return remain in the footer. Review and Inspect share this domain
composition while retaining their original eligibility and owner routes. This
extends the unpublished Repository batch, with preview review before publication.

Record inspection dialogs retain their standard modal header and use readable
metadata facts plus a brief explanation of scope. Technical details preserve
the original references. The selected repository is named in the description;
the parent review layout remains as reviewed. Evidence rows keep right-aligned
Inspect record buttons and separate result pills.

### Repository Control batch-four preview

Repository retains its shared compact-control overview, register and selected
context. All five summary cards—Total, Ready to register, Registered, Needs
attention and Retired—stay in one row at supported desktop widths, as the
operator requested. **Requests** and **Repositories** use the shared segmented
control in the modal header. The Requests attention count comes from the same
owner snapshot as its list and confirmation dialog. Optional modal header actions
extend Teras; callers without that option
retain their existing composition. Summary cards use the existing five-column grid.

Creation uses neutral full-width Repository, Workspace ownership and Approval
sections with readable paired fields and one scrolling body. Owner result chrome
appears only when a result or failure exists. Completed requests show original
read-only facts and a compact result, with technical references disclosed on
demand. The selected active repository shows registration complete and available
inspection rather than a duplicate disabled Intake action. Draft switches use
the existing discard guard. This is the first operator-review slice of the wider
Repository repair batch, not full Repository operating acceptance.

Repository onboarding keeps that composition. A repository awaiting onboarding
has one primary **Continue onboarding in Registry** action and secondary
inspection. Creation/linkage results provide the same exact-identity handoff.
Registry reuses the actual details, source setup and activation workflows. The
obsolete prototype-local admission modal and writer are removed; historical
demonstration receipts remain read-only and cannot establish current readiness.

Registration keeps its content-sized form and shared fields. Purpose, Checking source changes, and Security policies group user decisions; metadata already known from custody
is read-only. Repository type fills internal category/role, and existing shared
Intake choice labels provide explanations. Advanced overrides and technical codes
stay available without dominating the main task. Form errors name missing choices,
owner-read failures retain input, and leaving edited details uses the shared guard.
Completed matching request answers can prefill a pristine form without overwriting
an edited draft or inferring a security decision. Existing check IDs remain exact.
Normal review facts use human labels; protocol/category/role/provider IDs remain
in technical details. Successful decisions lead to source setup or activation;
submission is visibly distinct from completion. First reads, preparation and
command progress show shared waiting feedback. Interrupted submissions retain
original identity, freeze the reviewed decision and offer original-request recovery.
Leaving an uncertain result is not labelled cancellation or an unsent draft.

### Selectable activity timelines

Use the shared contained timeline. Stack the date (DD/MM/YYYY) above the time
(HH:mm:ss) in semibold. Keep event text in the middle and right-align
the status pill on every row, including compact cards. Event details use the
same date and time. Governance uses UTC and labels it. Delivery, Proposals,
Repository Control and Model Operations use the operator's local clock.
Reserve the header's count position for the number of events or loaded range.
Place filters in the body. Keep selection and the visible row stable when more
results arrive. The list owns scrolling. A bounded preview may link to full
history. Complete event sets scroll locally. Registers keep their page controls.

A paged source requests one more page when the user reaches the end by scrolling
or keyboard. An initial short page may fill once. Provide a manual continuation
when a sparse page or an insertion cannot create another scroll gesture. Avoid
further reads on failure until explicit recovery. Respect the source's ordering,
scope, revision and permission checks.

### Primary Console activity controls (batch three preview)

Governance Activity keeps the primary shell heading and uses the shared Teras
actions, selectable timeline and event inspector both inline and in Activity
History. Keep the action as the title. Start the second line with the readable
source in the same amber as work references, then a middle dot and the subject
in secondary text. Keep the source as plain text within the selectable row.
The timeline drives the adjacent inspector. Keep the subject, outcome,
summary, source, actor and any next actions visible. Group original evidence in
the compact technical table. Activity History shows page limits and source
problems in the timeline heading. Keep the full source breakdown in the page
export. The dialog supplies the space above the search bar and the bar supplies
the space below it. Only the inline view needs local height control.
Keep the launcher beside the heading. Reaching the end of the timeline loads
one older page. Show progress in the description and keep the selection in
view when retained. Only sparse results need Continue search below the list.
Keep a failed continuation above the left panel with an explicit Retry.
Reserve the top right of Event timeline for the count alone. Right-align
Include record lookups on its own line below the count, with quiet supporting
type. Keep its position during searches. Recent activity and Activity
History follow the shared rule for the timestamp and trailing outcome pill.
The filter bar holds search, time, source, outcome and the export action.
Show the visible count or loaded range in a header pill. Keep coverage warnings
in the description, including for zero matches. Put the subject with the other
event facts and display the summary in a separate Recorded details field.

The selected Focus Center priority expands technical details into its remaining
height. Exact metadata shares the selected priority's existing scrolling area,
rather than using a second compact list scroller or expanding the attention queue.

### Shared waiting feedback (batch three preview)

Operator-requested loading maintenance extends Teras with one shared waiting
pattern throughout the Console. First reads use a quiet amber signal, a concise
task label and neutral skeleton rows that reserve content space. Partial and
background reads retain visible content and use the inline variant. Active
buttons show the same small signal and preserve their existing action guards.
This is presentation feedback, never an invented percentage or completion claim.

Bind feedback to the actual local request state, not text matching, a global
network interceptor or a permanent business state such as awaiting approval.
Do not show empty results before the initial read settles. Failures and retained
source warnings replace loading feedback; existing recovery controls remain.
Long waits say that the response is still pending without claiming a timeout,
retrying a mutation or concealing an error. Motion uses transform/opacity only,
stops when unmounted and becomes static under reduced-motion preferences. Keep
the existing typography, panel chrome, navigation and workflow layouts.

Source changes stay in the unpublished maintenance batch for visual review.

Teras is the shared UI primitive layer. Operation domains compose surfaces
through Teras layout primitives and exposed component props. Domain-local CSS
is an exception only when inspection proves that no accepted primitive can
express a required composition or scroll boundary and the exception is
discussed first. It must never recreate shared panel, button, pill, register,
modal, filter, progress, guard, or selected-context chrome.

New visual primitives, modal sizes, panel treatments, action placement rules,
or reusable density variants require operator discussion before
implementation.

## Domain Shape Posture

- Delivery is a completed current-shape app-sized fullscreen workspace.
- Proposal is a completed current-shape compact focused workflow control modal.
- Repository is a completed current-shape compact focused repository control modal.
- Prototype is a completed current-shape compact control with a stable
  Prototype Dashboard and Preview Runtime surface.
- Product Portfolio is a completed current-shape fullscreen workspace.
  Products, Publication, Product Dashboard, and Curation operate over active
  product identity. The obsolete compact posture-control baseline remains
  revoked.
- Model Operations is a completed current-shape Compact Control with a stable
  profile dashboard, direct Workbench entry, normalized ownership tree, and
  focused domain guards. Purpose-profile requests use their existing live OOS
  integration. Epic 1313 stages Models & routing in the same Compact Control
  with existing Teras primitives; exact-source Security acceptance, commissioning
  and operating proof remain required for the extension.
- Orchestration is a completed current-shape fullscreen workspace with Home,
  Definitions, and Runs. Configured live mode now projects strict OOS
  definition and run truth, requests the admitted validation run after explicit
  source/approval review, and routes only currently available controls;
  disconnected preview remains explicitly local and is not durable evidence.
- Lifecycle Transitions now uses its accepted dedicated full-viewport Teras
  workspace. Runtime Readiness consumes separately admitted Platform observations and local
  host telemetry. Agent Console uses the separately admitted OOS/CGG request
  path. Their reviewed local integrations do not establish remote/team access,
  model entitlement or stage/production qualification.
  Authority decisions stay in the originating domain and the named authority;
  they do not add another Workbench visual profile.

Shape can differ by surface purpose. Visual language cannot drift.

## Operational Dashboard Preview

The operator authorized a Prototype Dashboard trial informed by the official
[Octopus project dashboard](https://octopus.com/docs/projects/project-dashboard)
and [Vercel deployment views](https://vercel.com/docs/deployments). It uses a
full-width project/next-action header, four substantial status cards, balanced
Runtime/source and Readiness/evidence panels, and a wide issues section. Existing
Teras neutral detail panels reduce competing emphasis; the four summary cards use
the primary amber rail treatment with header-aligned state pills and smaller
supporting facts grouped in a neutral inset card. Preview Runtime and Source Authoring remain primary actions
alongside the eligible workflow action. Source/handoff inspection retains a concise
purpose description. Exact references use the existing technical disclosure. One bounded
content region preserves natural panel heights and native scrolling. The trial
adds no theme, authority, analytics or workflow gate. Visual acceptance and coherent
batch publication remain pending; this is not a new live baseline.

Closure and Resume Closure are primary workflow-entry actions on this Dashboard;
View History and focused read-only inspections retain secondary emphasis.

## Delivery Repair Preview

The operator approved the Delivery inspection repairs in the existing uncommitted
UI batch. Preserve the six areas, native active/locked workflow components and
all owner gates. Repair readable table/board minimums, natural-height scrolling,
status semantics, dirty exits, and supporting-detail hierarchy. Delivery Home
regains an inline advisor using the existing governed Agent session and request
path with bounded Delivery context. No local scripted replies or new mutation
authority are introduced. Keep exact references available in technical details.
Architecture Packet retains its accepted JSON schema; this pass improves its
guidance and draft protection without replacing the authoring contract.

Home polish follows the existing shared patterns: the advisor switches Run to
Cancel during a request, and recorded Recent Activity uses `TerasTimeline` with
timestamp, original owner title and package context. Full source narrative and
exact actor/event/package/receipt references remain in technical disclosure.
The activity timeline sits inside a shared contained-list frame at the operator’s
request, with its existing internal scrolling.

Execution lane rows fill the board canvas so their native horizontal scrollbar
stays at its bottom while shorter lanes retain their natural height.

Execution action draft, review and receipt panels use the standard padded frame;
content must remain inside rounded edges and lower inputs must remain reachable
through the modal body scroll.

Visual review happens in preview before the combined batch is published.

## Baseline Visual Rule

The approved Orchestration maintenance preview keeps its three areas and shared
patterns. Home's attention queue fills the space below the compact service
summary; full service inspection opens on demand. Qualification checks retain
their natural height without an internal capped list. The advisor follows below
when necessary, with column scrolling rather than clipped primary content.
Registers preserve readable columns and scroll access; dashboards retain all
inspectors and exact evidence in technical disclosures. No new domain-local CSS,
visual theme, execution authority or runtime component is introduced.

Flat action panels use the standard panel gap between headings, facts and
buttons. Shared list and selector-rail insets leave room for hover lift and
keyboard focus at the first and last rows, while preserving the containing
panel's height and scrolling.

Live Delivery inventory status is owner-scoped read truth, not a blanket write
readiness badge. Each workflow owns its live operation checks and durable
evidence; Home must not describe a canonical OOS read as a prototype-local write
path or claim mutation authority from inventory visibility. Explicit disconnected
preview keeps local status. Read-only direct ART inspection, local tree drafting,
reviewed canonical apply and source-session start remain distinct actions.

No surface is visually baseline-approved unless it has:

- accepted domain or surface contract
- Teras primitive alignment
- coherent zone model
- source-of-truth and status semantics visible in the UI
- no stale legacy comparison path
- focused preview or validation proof


## Lifecycle inspection repair preview

Batch three reuses the existing full-viewport register and Teras components.
Readable project/next-owner rows keep Updated visible; raw versions move to the
selected Record details disclosure. Full route names, concise source status and
separate source-reported/owner-confirmed labels preserve meaning at narrow desktop
widths. Natural-height selected and evidence panels scroll as one existing stack;
event disclosures retain all exact references. No new CSS or primitive is added.

## Registry inspection repair preview

Batch three keeps Record/type, Owners and Status in one readable register.
Selected facts and natural-height lineage share the existing scroll stack;
exact evidence uses Teras technical details, and mutation/request/receipt labels
remain distinct. Retained source is visibly marked and new actions require a
current reconciled read. Existing discard guards protect authoring and do not
interfere with read-only history. Intake examples explain power-user fields
without guessing classification or granting new authority. No new visual
primitive, CSS or workflow service is introduced.

Guided Registry registration orders Purpose, Responsibility and Checks in existing
Teras trays. User-facing labels explain decisions; owner metadata, validation role
and evidence bindings are prepared automatically. Advanced role/check overrides
remain deliberate and inspectable. Automatic facts, operator intent and actual
passed validation stay distinct. No new CSS, modal size or visual primitive.

Registry forms follow the existing Workspace Intake pattern: standard-width,
content-height `TerasModalShell`, one scrolling body, grouped fields and footer
actions. Promotion, direct classification and record changes do not use wizard
shells, selected-subject banners, side panels or progress navigation. A necessary
metadata confirmation and each submission outcome use separate standard Teras
dialogs. Receipt/history details stay available through disclosures and original
request controls. Accepted requests remain submitted, not completed. The shared
wizard primitive remains unchanged for actual workflows elsewhere. This is
uncommitted preview maintenance, pending operator review.


## Dev Integration inspection repair preview

Keep the profile-centric workspace and the accepted Intent, Runtime Contract and
Review request stages. Live operations use the existing register/selected pattern;
connection facts and exact capability references use technical disclosures. Operation
history is scoped to the workspace, grows in ten-record increments and opens any
loaded original operation in the same standard details dialog. Owner events, receipt,
source version and exact request remain inspectable independently of the current
catalog. Counts describe loaded records and never imply a complete lifetime total.

Current, retained and design-preview records stay visibly distinct, including nested
profile/support dialogs. Natural-height Overview and request-review panels share the
existing scroll stack. Confirmation captures the reviewed profile and source; it
cannot follow a later selection or keep working after the owner removes that action.
Reuse Teras components without new CSS, modal dimensions or a shared wizard change.


## Governed Releases maintenance preview

Reuse the inventory table minimum widths and existing Dashboard zones. Natural
height and existing body scrolling keep reviewed values reachable at shorter
desktop sizes. Preserve the accepted release/runtime draft and review structure;
this is not a generic wizard conversion. Carry explicit sample provenance into
nested screens and label simulated actions accordingly. Group candidate/source
references in technical disclosure while retaining every exact value.

Connected product records and protected owner workflow navigation reuse the same
interface. Recorded evidence does not become executable workflow progress. Source
health, product capability, release state and runtime observation remain distinct.


### Repository request navigation (2026-11-03)

The repository workspace uses **Workspace** as its kicker and **Repositories**
as its title, matching the Proposals workspace. **Requests** reads canonical
Proposal repository requirements. **Repositories** lists repository records.
Its attention count includes unresolved requirements and interrupted confirmation;
resolved requests remain inspectable in history and do not contribute to attention.
Loading, unavailable or stale source counts are unknown, never a successful zero.
Retained unavailable metadata is read-only. Exact attention/Handoff links open the
requested Proposal requirement; a missing target never silently selects another.
The existing reviewed OOS confirmation binds the exact Proposal version and verified
custody receipt. The Console does not auto-resolve requirements or change Disposition.


Request fulfilment starts with the shared **Create new / Already created** method
control. Only the selected method's fields are visible. The creation action and
attachment selector are separate forms, with draft state preserved across method
switches. Attachment uses a known repository or a GitHub URL, automatic provider
identity lookup, explicit purpose acknowledgement and reviewed custody approval.
After success, one associated result is read-only with notes and confirmation;
multiple matching results use a selector. Owner unavailability stays explicit.

### Adding repositories

The Add a repository panel in **Repositories** offers separate **Create repository**
and **Link existing repository** entries. Standalone linking reuses the Proposal
attachment form's verified lookup and explicit approval, without a Proposal
association or fulfilment confirmation. It works before any record exists;
creation and linking retain independent capability gates. Known prior links
open the existing record. Success, pending lock, draft guard and retry identity
remain inside the existing modal and Teras patterns; no new wizard is added.

### Deferred application verification

Repository registration derives source-owner governance participation for an
application; application test-plan prose stays optional. Source controls and
application verification have separate status. Owner setup can begin with no
application suite or marker. Eligible active repositories expose **Verification plan**, which loads the current reviewed plan and offers manual checks,
existing test commands or both. Saving uses the existing exact-source review
workflow, not direct profile mutation. Instructions never display as completed
tests. Independent source controls are retained.

The editor pairs saved counts with the method choice. Mixed plans show both
editors together. Changes that would remove a saved method warn before review.
The review replaces the editors and lists changed checks and affected files
first. Preserve the draft on return. If the saved plan changes, keep the draft
available for comparison and require confirmation before replacing it. A
manual outcome starts blank in Delivery and requires a separate observation.

The dialog title names the job: **Verification plan** (or **Repository
setup** for initial controls), with the selected repository beneath it. The
current form or selected request precedes a bounded **Previous requests** list.
History rows distinguish setup from verification, readable status and update
time; request IDs and service action codes belong in Technical details. Opening
a retained request preserves its original identity. A finished request offers
**Start new verification change** or **Start new setup review** without altering
the original result. A completed source request never represents passed
application checks.

## Repository onboarding example

Explicit disconnected preview reuses the repository onboarding details form and
single review dialog with a labeled sample notes application. The sample can be
edited and its decision reviewed, but it cannot submit, run source setup, activate
a repository or read provider custody. No real repository or successful receipt
is implied. Live onboarding continues to require verified custody and current
workspace authority. No advisor is introduced by this review sample.

## Model maintenance preview

This batch retains the Model workspace's two pages and shared Compact Control
register/selection pattern. Purpose profiles remain the default page. The
Profile Dashboard leads with purpose, policy permission, permitted workflows,
reported blockers and the next useful action. Reference explains the scope
of its evidence and shows the evidence status and all five reference facts
on entry. Keep its three inspection buttons together below the table.
Within the inspectors, secondary source details may use Technical details
when they would crowd the findings.

A bounded policy summary describes permission and activation. Provider
health and invocation activity require separate evidence. Profile lifecycle
evidence is labelled as profile change evidence.

Workflow routing separates model/connection, native reasoning or thinking,
health and inheritance into register columns. Review Routing uses a standard,
content-sized dialog. Its body scrolls when ordered fallbacks need more space;
source revision checks, model eligibility, boolean effort values, four-fallback
limit and draft guards remain intact. The default row is included in the shown
count but is not counted as a workflow.

Profile forms group purpose and usage separately from policy references. An
explicit action may reuse recorded references from an existing request, with
an applicability warning. It never copies identity, purpose, data choices or
approval. Pending submissions keep their original identity and cannot close;
unknown outcomes recover that original request. Browser recovery retains only
the request reference, not a copy of its context or policy intent. A failed
background read closes the authority gate and offers Retry; an independently
recorded submission is still shown as successful if the register refresh fails.

API connection setup selects the source-confirmed new connection and offers a
continuation to its exact model-registration context after a stored key is
reported. Keys retain their transient input and Platform custody boundaries.
Experimental provider qualification stays visible. Operation outcomes explain
what happens next while keeping source IDs and failure codes inspectable.
This is unpublished maintenance preview work pending operator visual review;
isolated browser responses prove interface behavior, not live account or
mutation qualification.

Disconnected Model preview exposes the same request, review, connection and
routing forms for visual inspection. Input and local draft navigation are
available, alongside labelled sample request and operation history. Final
submissions, provider/account changes, real discovery and key storage remain
disabled. Sample catalogue discovery stays in memory and never contacts a
provider. Preview samples are selected only by explicit disconnected mode;
missing or failed live authority must never select them.


The approved single-form refinement removes the request wizard and its progress
state entirely. Reuse the standard content-sized dialog with a scrolling body
and pinned actions. Workflow, name, purpose, reason, environment, data sensitivity
and optional extra rules are the normal inputs. Resolved technical references
remain read-only in Technical details. The integration-maintainer path is an
explicit separate choice, preserving full-reference capability. A result is a
separate compact dialog. Profile request help distinguishes user choices,
automatic preparation, missing setup and later review without claiming every
control is currently Active. Visual states were reviewed at1280 and1700 pixels;
operator preview approval still precedes publication.

## Registry usability maintenance preview

Nested Console workflows use the existing normal panel gap when a heading and
its fields, facts, list, history or result body have no separation of their own.
Preserve established compact/custom layouts, tray offsets, register chrome and
the primary Console visual profile. Registers without a filter bar use a real
header/body layout, including their existing body sizing and pinned footer.
Resource evidence shows the capture time once. These repairs remain in preview
until operator review and batch publication.

Register identity, status and action columns retain readable minimum widths;
status pills keep their standard single-line treatment, with wide tables scrolling
inside their register. Sticky table headings are opaque. Architecture authoring
and evidence columns scroll independently without compressing review/results;
the canonical packet uses the existing tall read-only text field.

Dev Integration's Profile Dashboard uses standard panel spacing between the
heading and content in Identity and provenance, Declared support boundary,
Declared execution profile, and Profile checks. Preserve the existing tabs,
panel frames, data and actions; this is a spacing repair in preview.

Retain the summary composition and Teras form layout. Give record Type its own
column with a compact, single-line pill in inventory and activation registers.
Evidence panels use standard panel spacing between heading, facts and details.
Show repository record counts as loaded counts; separate linked products from
responsible repositories in the same existing column and selected-item facts.
Use human type labels in the selected record, guided component-type choices in
metadata editing, and preserve unknown legacy values plus complete-record access.

Product/Component classification results distinguish recording from activation.
Disclose Governance Git storage before metadata entry and again at review.
Preparation is a read, not a submission; an enabled choice must never announce
itself as unavailable. Healthy immutable histories have no refresh action;
failed histories offer a section retry and pending originals retain progress
visibility. These changes remain preview work pending operator review and live
publication proof.

History pagination applies to populated request lists, including card lists.
Empty, initial-loading and failed history sections show their state without row
count or page-size controls. Keep navigation for a later empty page or a native
continuation; absence of rows on one page must not strand the operator.

Automatic Registry freshness checks run quietly: retain the current record list,
selection, page and draft while reading. Reserve blocking loading treatment for
initial reads, explicit refreshes and navigation. Pending request polling keeps
the current history page. Failed background reads still show the unavailable
state and block new actions; entering activation waits for an in-flight source
read before preparing the exact current candidate.

## Refresh and workspace navigation continuity

Routine same-scope freshness checks keep the current rows, selection, search,
history page and draft visible and usable. They do not replace a populated
register with its initial loading skeleton or invalidate same-query repository
choices merely because another read started. Initial reads, changed filters or
source scope, and explicit operations still show their appropriate loading
state. A failed source read remains visible and closes the relevant action gate.

Retain search, filters, selected identifiers, workspace tabs and presentation
pagination in shell-lifetime memory, using fixed field keys and a bounded
entry count. This memory contains no source records, authority decisions, open
dialogs or workflow drafts and is never written to browser storage. Workspaces
still unmount when closed. Returning re-reads authoritative data; source cursors
and version checks remain owned by each reader. A document reload starts fresh.

Model Operations keeps the two tab readers at workspace scope. Returning to a
loaded tab revalidates quietly against the retained read state. Inactive tab
register polls pause; progress tracking for an outstanding original operation
continues. Existing dirty-draft guards and submission checks remain in force.
Retained tab data is last-known state until the resumed reader confirms its
source. It cannot make an action eligible merely because its rows are visible.

### Prototype inspection maintenance preview

Preserve the existing compact register, professional dashboard and per-workspace
workflow layouts. Search controls survive loading and zero results. History
retains all available lifecycle events with explicit owner/example provenance.
Source Authoring uses human task labels and the existing technical disclosure;
new work is distinct from retained-request recovery and guards unsaved input.
Closure requires an explicit action choice and uses standard field helper copy
for evidence prerequisites. Optional text/note-field help follows the existing
select-field helper treatment and accessible label/description separation.
This batch requires visual review in preview before publication.

### Source workspace assistance preview

The shared Prototype and Delivery editor uses Files, Editor/diff and AI assistant
columns in the existing full-viewport modal. Named regions scroll independently;
saving remains in the fixed footer. The assistant composer and proposal actions
stay visible, with conversation scrolling above. Explicit file context includes
selected unsaved buffers only after Send. Questions and edit requests are distinct;
AI edits appear as reviewable diffs before local application. Later selected-file
edits block stale proposals while unrelated changes remain intact. Source access
and exact acceptance/publication remain separate in the calling workflow. No
layout here grants broader source, model or runtime authority. This approved
direction remains in preview for operator visual review.

### Source explorer refinement

The shared source workspace shows expandable folders and compact file rows for
all paths returned within the existing owner scope. Search reveals matching
ancestor folders; it does not silently stop after 100 files. Partial owner trees
remain explicitly labelled and cannot prove new paths absent. Folder navigation
supports arrow keys, Home and End; file checkboxes select explicit AI context.

**New file** and **New folder** start in the selected folder. Folder creation
adds a visible empty `.gitkeep` file through the normal local buffer and private
draft save path, because Git does not retain empty directories. The form explains
this before creation. Existing files/folders, unsafe/out-of-scope paths and a
file used as an ancestor are rejected. Creation does not publish source.

The Files and assistant columns have bounded desktop widths so the editor uses
the remaining space. **Hide AI assistant** expands the editor without losing
the conversation or unsent prompt. The standard compact layout remains in use
at smaller viewports. This refinement remains unpublished for operator review.

### Source workspace grouping preview

Reuse the existing inner content trays to separate file browsing, import tools
and private-draft details. The editor has a full-width framed toolbar: view
selection and file actions remain distinct groups. The AI panel frames its
conversation area, included-file disclosure and request composer; proposal
decisions remain separate from sending another request. Preserve the current
three main panels, independent scroll areas and fixed save footer. Grouping
changes no source, save, AI or publication authority and remain in preview.

### Embedded application preview

For explicitly connected UI projects, reuse the centre Editor panel for
Edit/Diff/Preview and code-plus-preview split. Preserve code/editor state and
existing Files/AI panels; Hide AI assistant provides more space. Split stacks
inside a narrow editor container instead of clipping either pane. Runtime
status, version disclosure, unapplied-draft notice and Refresh/Open in browser
actions sit in an existing content tray above the bounded application frame.
Show loading, slow-frame, stopped, stale, embedding-denied and error states
without losing edits or claiming source application. This remains unpublished
for review. Runtime content stays on its own origin and its owner's controls;
no preview binding means no invented Preview action.

### Advisor context and continuity maintenance

Retain the existing Agent/draft panels and source editor. Conversation state is
visible separately from workflow/source save state, with compact New/Earlier/
Retry and explicit server/browser choices. History reading never claims model
work; unknown outcomes retain explicit original retry. Keep the composer usable
for unsent input while history is unavailable, and disable model submission until
history is ready or current-context-only is chosen. Local diagnostic commands
remain usable. Existing native modal movement and independent scroll areas stay.

Primary/docked item context uses a compact selector in the existing context card,
defaulting to page overview. The item is read only after a request; disclose that
data choice, actual version and incomplete coverage. Draft advisors retain their
exact edit scope. Context diagrams may include other views read-only through a
collapsed Supporting diagrams list. The source editor uses Included files for
Read only/May edit choices; added supporting files default to read-only. No new
dashboard, agent roster or competing editor is introduced. These controls remain
unpublished until operator visual review and normal composed source acceptance.

All agents use the same compact connection badge and muted 10px monospace
conversation status bar: primary, docked, workflow advisors, Delivery Home and
both source editors. Keep conversation information outside the scrolling
transcript, once per agent, with full status on hover and conditional recovery
actions. Bars at most 360px wide show only the connection dot; the full label
remains accessible and available on hover. Wider bars retain the status word.
Connection observations come from the shell's single existing service check,
without extra polling per advisor. Online means the assistant service is reachable;
model eligibility is checked on send. Checking, offline, stale and unavailable
stay distinct. Draft permissions and workflow/source save state remain separate.

The source assistant gives Conversation its own inner panel and scroll region.
New conversation is a compact labelled icon at the left of the request action
row, with Ask assistant or Propose changes on the right. Conversation keeps its
heading and frame; Included files remains a separate panel above it. Workflow
advisors keep the same glyph and button styling at a slightly smaller 28px height
in their existing status line, separate from Run. No empty footer or dedicated row
is created for this action; recovery and undo controls remain conditional. The
editor retains its 32px action-row button.
Stretch the Ask/Propose control across the composer with two equal, centered
options. The message field keeps an accessible label and shows only the
mode-specific placeholder. Empty conversation guidance begins at the top;
longer replies scroll inside the message region. Both editor consumers use this
same presentation.
Keep the Included files frame and disclosure visible. A long list scrolls within
the file permissions area while Conversation scrolls independently below it.

On short desktop viewports, the source columns retain a readable minimum height
and scroll inside the fixed modal body; messages are not squeezed to zero height.

Delivery Home uses the shared advisor without a separate Delivery context
inspection block. Keep Item context when available, and retain the controller’s
actual context, permission checks and unavailable-context messages. No empty
footer remains when there is no item selector or recovery action to show.

The primary and docking Agent Console expose the same New conversation icon in
their existing status line. Reuse the controller’s reset path: successful session
closure clears working input and conversation, preserving mode and source records.
A failed close retains the unsent input and conversation. Disable the icon during
a request, mode change or initial history read. No additional row is introduced.
Console agents use the terminal layout. Workflow advisors use the Teras
advisor panel. Source assistants use the source editor's conversation,
file-permission and change-review layout. All three share the conversation
status line and the compact Recovery dialog. Show earlier messages from the
status line when available. Distinguish loading history, retrying a save, and
choosing a conversation copy. Explain temporary conversation storage before
the operator continues without history.

On short desktops, the floating Docking Agent keeps the active context visible
and collapses the summary and item selector by default. Context details reopens
both where applicable. The dock uses a single-row header and gives the
transcript more height inside a workspace. The model label sits above each reply
to leave the full line width for reading. The transcript scrolls independently
of the input and Run.
An available context shows a compact shield with a hover and keyboard explanation
of the check before sending. Unavailable and detached context retain text labels.


### Execution workflow navigation

Keep the compact package rail, white board/family canvas and dark ART tree.
Current Execution omits only an empty New lane; it never drops legacy records.
Owner-projected board posture is distinct from native ART status and from
permission to execute. Closeout Pending remains visible after the final child
finishes, with a separate reviewed closeout action. Recorded sessions and
prepared candidates guide explicit work selection. Child blockers retain exact
scope. Session follow-up actions use the existing action rows and read-only
history locks; human PR review remains a link. An item on the current board
can reopen its recorded session after native completion for source closeout.
Confirmed effects refresh connected data without resetting local drafts or
refreshing on modal entry.

New items in Edit Work Structure use the recorded parent's PI by default. A
planned item selects an iteration from the saved calendar or a registered
program-wide placement. Changes to the selected PI clear the iteration choice.
An unplanned backlog Feature can still be added. For a committed Epic, open its
Feature board in PI Planning and use Add Feature. The dialog shows the Epic and
PI, the Feature delivery target, and the first Story or Defect's iteration.
The saved objective and current assignments remain in place. Confirm the
addition once and use the saved result to refresh the board. The Operator Remark
in Edit Work Structure creates a reviewed work note for existing or new items.


### Package-scoped technical planning

The shared Teras planning layout owns the workspace frame, planning panels,
responsive reference layout, and scroll boundaries. Delivery supplies the
work records, plan fields, policy, and actions.

Technical Plan & Approval opens under Manage Package or from a specific work
item’s start review. Keep package identity and the item that brought the
operator here visible. Return to the exact work-start review after recording
or to work selection when the plan was opened from the package.

The top navigation uses the existing progress-step pattern for **Choose
scope**, **Plan the changes**, and **Review & record**. All three steps are
directly reachable. Selected scope and recorded approval use observed values.
Validation, explicit approval, and confirmed recording retain separate
outcomes. Keep the advisor alongside the plan, sequence, and saved
architecture. The full-map and saved-diagram viewers provide more space.

- **Choose scope** groups real work by Feature, with search, a selection
  filter, and bulk selection of the items shown. Open package-level work by
  default. Display a group’s selected count with its heading. Fill work type,
  ownership, and parent details from the package records. Give the plan
  rationale the available writing height alongside the scrollable tree.
- **Plan the changes** uses one section editor at a time. Change-group entries
  show the actual covered work, the repository, and whether files change.
  Present the five planning areas in order, starting with work and ending with
  verification. Describe required approvals before linking them from dependencies.
  Reuse the numbered step selector from Delivery hubs where the editor fits.
  Keep the same order in the compact selector and in Review. Operators can
  open any area directly. Use the Teras view switcher when an area has
  multiple sections. Give a single section its full content space.
  Open verification coverage, check settings, and source lookup forms in
  focused dialogs. Use the remaining height for the selected section
  with a full-height section frame. Primary entry lists take the remaining
  height and scroll within their own frames. Nested lists have bounded,
  independently scrollable frames. Keep search and add actions on one row
  when space allows. Related choices sit side by side when they have room.
  Put the section title above its contents. Use a searchable entry list and
  a dedicated detail view in the same section. Returning from an entry restores
  the search, scroll position, and focus. Use the same entry navigation when
  inspecting lists in Review. Open record additions in a Teras dialog and
  apply them only when the operator chooses Add to draft. Use a compact dialog
  for short forms. Keep values and selections for an existing record inline.
  Assign from work in scope, with known single-repository boundaries. New
  groups receive stable identifiers, and selecting work fills its observed
  repository. Source order derives its nodes from the groups that change
  files. Choose groups, work, and recorded verification areas from lists.
  When the form cannot open a saved value, open repair on demand and retain the
  original until repaired text is applied. Retain free text for reasons,
  outcomes, and recovery steps. Let plan notes grow with their contents inside
  the section scroll area. Give access and execution notes more writing height.
  Stack the two rule fields when the editor is too narrow for readable columns.
- **Implementation sequence** opens from Plan the changes. Show source changes
  in dependency order with approvals and other groups available in the list.
  Place the generated graph directly in this view. Focus on the selected
  item and its direct prerequisites and dependents. Label the meaning of
  start, closeout, merge and approval arrows in the graph toolbar. The full
  dependency map opens at readable scale with an explicit Fit option.
  Selecting a node highlights its linked paths. Items without recorded links
  remain visible in a labelled region of the map.
- **Saved architecture** is a read-only reference within Plan the changes.
  Display one retained diagram with visible name and navigation. The same
  viewer supports zoom. Give the finalized brief its own reading panel.
  In short windows, use the Teras view switcher to give each reference panel
  the available height, both here and in Implementation sequence.
- **Review & record** leads with a summary of scope, source changes, required
  approvals, and verification. Place open decisions, recovery, and section
  details in quieter follow-up areas. Open a planning area and an individual
  entry for details. Match the plan editor's verification labels and case
  summaries. Use the shared entry panel and Back to entries action for
  review details. Size short lists and records to content. Long lists use
  the available height and restore their search and scroll on return.
  Show validation issues on the review step
  with links back to the relevant editor. History uses the same inspection
  surfaces with edits locked.

The owner checks the exact plan and work binding. Source order, readiness,
permissions, and approval remain based on the existing workflow and contracts.

Verify Technical Plan at both supported desktop sizes with an ordinary plan
and a large package. Frame the list and the selected item's editor so their
relationship is visible. Check text size, readable wrapping, control alignment,
and clear instructions at the point of use. Keep workflow steps, active tools,
and primary actions visually distinct within the shared Console patterns.

Compact advisor feedback uses secondary typography and short gaps for notices,
evidence labels and retained Undo/history actions. It preserves the prompt after
an applied draft at short desktop heights; feedback remains visible and is not
folded into or confused with the conversation. Existing compact advisor consumers
share this treatment, with no change to history, permissions or reply handling.


The board offers one work-picker action per selected package. When Next Action
already owns Choose Work Item, Manage Package omits its duplicate. When another
move owns Next Action, or that read is unavailable, Manage Package retains the
work picker for inspection. Technical Plan has its own inspection entry and no
second work-picker button. Its workspace uses the Work Board for the same
picker; the label never implies a separate check operation. Package blockers
retain priority, and only work-start responses establish execution requirements.

Refinement identifier fields consume owner-supplied choices even when native
storage is text. Iteration controls follow the effective PI and supplied rules;
never turn uncommitted/retired roadmap buckets into PI assignments. Show unavailable
choices honestly and direct missing values to their existing Catalog/membership/
onboarding workflow. AI-filled values retain an explicit review-needed state.
Related unsaved metadata is context, never canonical approval.
