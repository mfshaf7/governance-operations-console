# Teras Contract

Status: accepted local-baseline UI primitive contract.

This contract and the executable guards under
`scripts/guards/shared/` define the active
primitive boundary. [`teras-normalization-worklist.md`](teras-normalization-worklist.md)
is an inspection record, not an API authority.

This file defines the product-neutral shared UI primitive contract for the
Governance Operations Console.

Teras is product-local shared UI infrastructure. It owns product-neutral
primitives only. Domain-specific read models adapt at the consuming edge.

Pending preview maintenance preserves natural row heights in opted-in scrollable
`TerasPanelStack` and `TerasZone` compositions. Non-fill rows use max-content so
primary panels do not collapse into or overlap their following panel. The fill
row retains its max-content minimum and remaining-space behavior. Non-scroll
layouts retain their existing sizing. A timeline entry without an owner-supplied
historical timestamp may omit its machine date rather than inventing one.

## Ownership Boundary

Teras may own:

- panels
- panel headers
- panel collapse action groups and title-overflow handling
- trays
- action buttons
- action rows
- split action-row variants
- dialogs and modal shells
- status pills
- summary cards
- rail cards and neutral card grids
- register tables and cells
- search and filter toolbars
- segmented mode switchers
- text fields with optional prefixes, note fields, text-list fields, and selects
- field grids and field stacks
- selected-context panels
- metadata lists
- stat grids and stat items
- neutral lists, status items, and signal items
- durable history timelines
- rail status and metric buttons
- choice groups and selectable rows
- workspace navigation buttons
- workflow hub frames and hub panel slots
- surface dashboard layouts
- advisor panels
- progress step selectors and step lists
- selected-action choice groups and detail panels composed from Teras primitives
- configuration/control layouts
- setup and readiness compositions assembled from neutral primitives
- activity log panels and full-log viewers
- empty states
- request loading states and decorative waiting indicators

Teras must not import Proposal, Repository, Delivery, Prototype, Portfolio,
Risk, Orchestration, Lifecycle Transitions, Runtime, Model Operations, or
Agent Console read models.

Teras must not own product-app-specific primitives. Tree node cards, tree
children, tree stacks, tree toggles, tree viewer/editor/selector behavior, and
tree-specific visual language belong to the Build Tree product app. Control
Board lane, package card, progress, and family-map dashboard shapes belong to
the Control Board product app. Context Board drawing and snapshot workbench
behavior belongs to the Context Board product app. Consuming domains use public
product-app APIs and adapters instead of promoting those shapes into Teras.

## Waiting feedback

Shared waiting feedback uses `TerasLoadingState`
and `TerasLoadingIndicator` across product surfaces. See
[Loading feedback](loading-feedback.md) for first-read, refresh, error,
accessibility and coverage rules. Dialogs, modal shells, wizards and panel headers
accept an explicit `busy` flag and task-specific `busyLabel`; action and utility
buttons accept `busy`. For a local check started by one action, use
`TerasActionButton` with a short `busyLabel`. The button reserves the larger
label size and displays the signal in place. Keep the full announcement
available to assistive technology without adding a second visible message.
Give each pending task one visible signal. Use the active button for a
single save, a header for a locked sequence, the footer for paging, the
list end for more history and the affected panel for independent totals.
Keep dependent placeholders silent. Verify actual movement, a static
reduced-motion alternative and a settled outcome. Keep background refresh
quiet when it needs no attention. The consuming workflow owns the real request state and
existing command/close guards. Teras supplies presentation only.

## Collection And Event Rules

`TerasList` owns neutral collection geometry, optional contained framing,
tokenized internal scrolling, and list semantics. It does not own row meaning
or external spacing. Empty states are alternatives to a list and must not be
rendered as list items.

Use:

- `TerasStatusItem` for a labeled state/check/evidence row with one semantic
  tone shared by the row and its status pill
- `TerasSignalItem` for a compact issue, event, action, or evidence summary
  with optional status or action content
- `TerasTimeline` plus `TerasTimelineItem` only for durable, ordered history
- `TerasActivityLogPanel` for operational command/apply/runtime output

`TerasTrayStack` remains the arbitrary-content composition stack. It must not
be used as a list substitute, and it accepts tokenized scroll heights rather
than caller-defined CSS sizes.

The retired checklist, signal-list, checkpoint, and timeline-row families must
not return. Consumers compose saved checkpoints from the neutral list and item
contracts instead of introducing a one-consumer primitive.

## Primitive Integrity

Using a Teras primitive means inheriting the primitive's visual state contract,
not only importing the component.

After an explicit surface discussion accepts a domain-specific exception,
domain CSS may:

- place a primitive in a local grid or panel
- set local width, height, min-size, gap, margin, or scroll ownership around
  the primitive
- pass product-neutral primitive props such as tone, read-only, density,
  selected, disabled, layout, accent, field density, spacing, title overflow,
  or className when exposed
- request a product-neutral Teras variant when repeated layout pressure proves
  the primitive needs one

The consumer must first try the accepted Teras layout and component APIs. A
local CSS file is not the default composition layer and is not justified by a
minor spacing, density, or sizing difference.

Domain CSS must not:

- target generated Teras internals
- override primitive-owned editable, read-only, disabled, selected, hover,
  focus, pill, button, panel, field, or fact-row chrome
- create hidden local variants that appear to be using Teras
- copy primitive chrome into a domain module to work around a primitive gap

## Visual Invariants

Every Operation Workbench shape must respect shared console visual language:

- panels, rails, trays, status pills, summary cards, action buttons,
  registers, filters, segmented mode switchers, modals, progress selectors,
  setup and readiness compositions, guards, navigation buttons, and advisor
  panels follow
  accepted Teras treatment when the pattern applies
- spacing, typography weight, button sizing, selected treatment, hover,
  disabled, read-only, warning, blocked, stale, and done states use the shared
  vocabulary
- accepted domain CSS exceptions compose only the boundary that Teras cannot
  express and do not recreate shared chrome
- new visual primitives require discussion before implementation

Shape flexibility is normal. Visual-system exceptions require an explicit
record.

## Panel Frame Rules

`TerasPanel` owns common panel-internal frame rows when the shape is a
product-neutral panel structure. Use the `layout` prop instead of local
`grid-template-rows` for these accepted frames:

- `header-body`
- `header-toolbar-body`
- `header-body-footer`
- `header-toolbar-body-footer`

Use `overflow`, `spacing`, and `density` only when the surrounding domain needs
the product-neutral variant. An explicitly accepted domain CSS exception may
still own grid placement, exact surface sizing, register/control minimums, and
intentionally local spacing around child content when Teras cannot express
that boundary.

Flat action panels that place a header, facts and an action row together use
the existing `spacing="normal"` rhythm. Let that panel gap separate the groups;
do not also add a metadata top offset for the same boundary. Panels whose
field stack or specialized composition already owns the gap retain that shape.

Scrollable lists and selector rails reserve a small internal inset for the
existing hover lift and keyboard focus treatment. Keep edge rows inside their
scroll boundary without removing the interaction treatment or expanding the
list's allocated height. Contained lists retain their larger frame inset.

Register panels use `TerasRegisterPanel` for the standard header, filter bar,
and scroll-owned table/list body frame. Use `density="normal"` for app-sized
or Delivery-style registers and `density="compact-control"` for focused
compact control registers.

`TerasRegisterPanel` accepts an optional footer for persistent register controls.
It reserves a separate content-sized row below the scrollable body; panels without
a footer retain their existing layout. Pagination uses the standard action row
and buttons within that footer rather than sharing the table's flexible row.
`TerasRegisterPagination` supplies compact ranges, pending/unavailable/empty
states, Previous/Next and a compact 25/50/100 Rows per page selector (default 25).
Use `density="compact"` when the register needs a lower-profile footer.
The selector and buttons use compact sizing. Enabled Previous and Next use
primary treatment to distinguish paging from row actions such as Inspect.
Keep this an explicit variant for registers that use the compact composition.
Use `registerReadRecovery` to place the recovery action according to what
the operator can still read. Keep the register frame and filters available.
When no authorized rows remain after a failed read, center the status heading,
one short explanation and the recovery action together in the register body.
Use the normal heading color. Use the same red as the pagination error for
the explanation, at the regular body text size and weight. Omit pagination and the footer. A confirmed
empty result keeps the normal empty state. On access loss, clear affected rows,
selected details and cached evidence, ignore late responses and offer **Check
access again** when a new read is possible.

When verified rows remain visible, keep them in place. Put Retry before the
red reason on the left of the pagination footer and page controls on the right.
Keep actions that require current data disabled. Retry the same failed search
and page. Offer **Refresh first page** when the previous position is invalid.
Preserve keyboard focus in the affected region when a recovery action disappears.
Verify the actual rendered heading, reason, button, spacing and contrast in
each affected host, including nested dialogs. Check recovery with the keyboard
and with stale details open. Keep unrelated panels usable. A retry must
repeat only the failed read and respect the current access and selection.

For a failed read outside a register, center the explanation and its safe
recovery action in the affected region using `TerasReadFailure`. Keep working
regions available. When authorized data can be retained, show its freshness.
Use a framed `TerasReadNotice` above the data with a red explanation and
the available recovery on the right. On denied
access discard affected data, including late responses. Offer **Check access
again** when a new read is possible. Never retry a submitted command from a
read error. Keep validation beside the field and check the original request
when a submitted outcome is uncertain.

The pagination preference key must match the reader's `useRegisterPageSize` key.
The preference is browser-local presentation only. Size changes reset the first
page while preserving filters and drafts. Pending actions disable the selector;
a retained page allows size changes unless an operation guard blocks navigation. Register table
scrolling resets vertically on page/size changes, preserving horizontal position. Existing table columns and summary meanings
stay unchanged. `useRegisterPage` may page a verified complete local collection;
operational collections retain native owner continuation. A search/filter change
resets page state before children render, so clearing a search cannot restore an
obsolete page. Exact selected originals remain outside page counts. Choice
fields and an individual record's event trail are not registers.

Record control surfaces use `TerasRecordControlLayout` for register-owned
first-screen structure. Supported modes are `register-only`,
`register-selected`, and `overview-register-selected`; callers must choose the
mode that matches the surface instead of recreating local register/selected
grid CSS. Every caller must also choose one accepted composition:

- `composition="compact-control"` pairs with
  `TerasRecordControlOverviewGrid` and keeps the selected/ingress rail at the
  fixed product-neutral `430px` width.
- `composition="fullscreen-register"` keeps the register dominant and uses the
  responsive `minmax(340px, 0.36fr)` selected inspector shared by Delivery,
  Product Portfolio, and Orchestration.

The primitive does not expose arbitrary side widths. New proportions require
an explicit Teras composition decision instead of a domain-local override.

Compact control top rows use `TerasRecordControlSummaryPanel` for the
summary/status side and `TerasRecordControlActionPanel` for the
ingress/request/action side. Domain code supplies metrics, workspace-status
models, copy, receipt text, and command handlers; it must not recreate the
panel frame, five-card summary grid, compact status detail dialog, boundary
tray, receipt tray, or action-row spacing locally.

Segmented mode switchers use `TerasSegmentedControl`. Primary navigation that
has its own row in a roomy control or dashboard dialog uses
`layout="fill" size="large"` to give each view an equal share of its panel.
Use the default size for workflow,
register, and board mode changes and `size="compact"` for narrow action rows
and per-field choices. `layout="fit"` hugs the options inside grid and flex
layouts. Panel headers that contain a switcher use `actionsLayout="inline"`
so the full control can move below the title when space is tight. Verify
that all labels stay readable and all options stay reachable at the supported
desktop widths.

The selected label stays dark on its amber background during hover and
keyboard focus. Unselected labels use a softer amber hover color. Teras
draws an inset outline for keyboard focus.

Every `TerasModalShell` caller declares `width`, `height`, and `bodyLayout`.
Every `TerasDialog` caller declares `width`, `height`, and
`contentOverflow`. Geometry has no implicit caller defaults.
`bodyLayout="scroll"` keeps the modal body scrollable at desktop fill height;
fill height must not silently replace the caller's scroll ownership.

Active workflow sessions, control surfaces and workspaces use stable shell
height. Their header and footer stay fixed while
panels, lists, logs, and other bounded content regions own internal scrolling.
A workflow hub is a bounded overview and launcher, so it uses content height;
the active workflow opened from it uses stable fill height. Compact request,
mutation, information, guard, and confirmation surfaces also use content
height within the shared viewport cap. Keep the same sizing policy through
loading, empty, populated and error states.

### Dashboard height

Choose the smallest comfortable shared width independently of height. Give
each dashboard an explicit height and body layout for the work it supports.

| Use case | Height | Body layout | Scroll behaviour |
| --- | --- | --- | --- |
| Tabs, editing, logs or frequently changing primary content | `fill` | `fill` | Keep a stable height and scroll within bounded regions. |
| A short overview with bounded information | `content` | `scroll` | Fit the whole body and scroll it at the shared limit. |
| A predictable primary column beside changing detail | `primary-zone` | `fill` | Fit the primary column. Scroll the other column independently. |

For primary-zone height, place one `TerasDetailGrid variant="balanced"`
directly inside `TerasModalShell`. Give it two named, keyboard-accessible
`TerasContentRegion scroll` children. The first region sets the height.
The second can grow without moving the shell or the first region. Both
regions can scroll independently when the first reaches the modal or
viewport limit. When columns stack, both return to natural height and the
body scrolls. Viewport width reserves the full height and uses `fill`.

Check short and long records, changed data while open, keyboard access to
the last action, and return from an inspector. Keep the sizing choice stable
throughout a task. Avoid row-count switches and per-dashboard measurements.

## Zone And Modal Rules

Common accepted shapes:

- focused control modal: top summary/capture or status/action zone, then
  register plus selected-record launcher
- configuration/control surface: selector rail, current values, and selected
  inspector/mutation column for backend-owned catalog or metadata controls
- workflow hub modal: selected record, current required move, current status,
  progress, receipt archive
- active workflow modal: progress/current-move strip, selected subject anchor,
  work body, optional advisor/context column, footer actions
- fullscreen workspace: summary/header, internal nav when needed, one active
  surface, panel-owned scroll regions

`TerasZoneLayout` owns constrained multi-zone operation layouts. Use
`variant="main-aside"` for the standard guided-operation body where the main
zone is dominant and the aside still carries real content. Use
`variant="main-support"` for compact guided bodies with a narrower optional
support zone. Dashboard-like primary/side bodies use `TerasPrimarySideLayout`.
Selector/value/inspector configuration surfaces use
`TerasSelectorValueInspectorLayout`. Domain code must not pass arbitrary
grid-template strings for these standard shapes. Every direct
`TerasZoneLayout` consumer declares its variant explicitly.

Main and aside stack at viewport widths of 1180 px and below. Main and support
stack at 1120 px and below. In the stacked layout the outer region scrolls and
each zone can use its natural height.

Each direct `TerasZone` declares `fit="fill"` or `fit="content"`.
`fit="fill"` assigns the remaining height to the final child while preserving
natural height for preceding children. `fit="content"` keeps every child at
natural height. Callers must not describe CSS track mechanics in the public
API. Opt-in `scroll` retains the fill child's natural minimum height and lets
the zone scroll in short windows; existing callers keep their constrained frame.

`TerasContentFrame` owns guided operation frames around a progress/current-move
strip and the active work body. Use its `standard` and `single-region`
variants explicitly instead of local shell CSS or a hidden default.
Its opt-in `scroll` preserves the lower panel's natural content height in short
windows while letting it fill unused height in larger windows. Existing callers
retain their fixed frame behavior unless they opt in.
`TerasContentRegion` owns nested fill, gap, and internal scroll behavior.
Scroll regions must preserve natural row height and scroll the region rather
than squeezing child panels. Domain code supplies the content; Teras owns the
frame rhythm.

`TerasStatusPill wrap="nowrap"` keeps concise status labels on one line even
inside a table or header that otherwise allows wrapping. The caller must verify
the complete label fits its column; it must not truncate or overlap adjacent
content. Other pills retain their existing contextual wrapping.

Vertical panel compositions use `TerasPanelStack fill="first"`,
`fill="middle"`, or `fill="last"` to name the child that owns remaining
height. Use `bounded` with the same position vocabulary only when one child
needs a tokenized internal scroll cap. Callers must not pass child counts,
mutable/final aliases, or child-level stack markers. Opt-in `scroll` preserves
the fill child's natural minimum height and makes the stack the scroll owner;
an expanded advisor retains usable input and transcript space. Existing callers
retain their constrained layout unless they opt in.
`minimumFillHeight="medium"` lets a scrolling panel stack keep its fill pane at
an 18rem minimum while distributing remaining height, instead of forcing the
pane's entire natural content height. Use it when that pane already owns an
internal scroll area and shares the stack with a bounded secondary panel.
A fill advisor inside a scrolling stack keeps long replies in its message
viewport so the reply length cannot push the prompt down the stack.

`TerasContentTray` keeps natural height by default. Use `fit="fill"` only when
its body must consume the remaining height allocated by its parent. Tray
callers must not expose the tray's internal row-track sequence.
`TerasMediaSnapshot` uses the same opt-in `fit` vocabulary. Fill stretches its
frame and preview image area while retaining contained image proportions and
natural metadata/action heights. Existing callers remain content-sized unless
they opt in; short windows retain a readable preview minimum and internal scroll.
`TerasAdvisorPanel` accepts the standard panel `fit` choice for callers that need
a collapsed advisor to keep its natural header height inside a fill slot. Existing
callers keep their current alignment unless they opt in.

`TerasFullscreenSurfaceFrame` owns fullscreen workspace shells with a summary/header
slot, nav rail slot, and active surface viewport. Domain code supplies the
summary model, nav items, active surface, and routing callbacks. It must not
recreate the fullscreen workspace grid, nav-rail sizing, main viewport sizing,
or responsive collapse locally.

`TerasPrimarySideLayout` owns primary-side slot surfaces that use a
primary top slot, primary fill slot, bounded side slot, and side fill slot.
Domain code supplies panels, read-model projections, and callbacks. It must
not recreate the dashboard split, side-column sizing, fill-slot sizing, or
responsive collapse locally. The side column uses the shared `430px` side
width so dashboard/status panels do not wrap into clipped actions.

`TerasSelectorValueInspectorLayout` owns selector-value-inspector surfaces that use the
selector rail, current-values body, and selected inspector pattern. Domain code
supplies the selector, value table/list, selected inspector, and mutation
dialogs. It must not recreate the outer three-zone configuration frame locally.
Use `TerasSelectorRailList` inside the selector rail for the standard
config-control selector list rhythm, spacing, and scroll treatment.

Modal rules:

- use `TerasDialog` for passive inspection, reference, information, guard, and
  confirmation dialogs that do not own a workflow transition surface
- passive information/reference dialogs omit `actions` when the only action
  would be `Close`; the header close affordance is enough. Guard,
  confirmation, inspect, export, recovery, and workflow-routing dialogs may use
  dialog actions because they carry real decisions or secondary actions.
- artifact, evidence, and reference dialogs must not own navigation to the
  next workflow step. Workflow routing belongs to the workflow shell, progress
  step selector, current-required-move panel, hub, or workflow footer. An
  artifact dialog may expose artifact-specific actions such as inspect, export,
  or view source details, but it must not become a hidden step router.
- full log viewers opened from panels inside operation modals must render as a
  top-layer dialog so the overlay, blur, and focus boundary cover the full
  screen rather than only the parent panel or modal region.
- fullscreen media, snapshot, and log viewers should not include a visible
  footer `Close` action. The header close affordance owns dismissal; footer
  actions are reserved for real viewer actions such as fullscreen, export, or
  copy.
- use `TerasModalShell` for workflow, request, mutation, receipt-producing, or
  workspace modal shells
- choose `TerasDialog`, `TerasModalShell`, or a workspace shell from the
  operator job, not from the desired dimensions; modal size is selected
  separately
- workflow, request, mutation, and dashboard shell titles name the stable
  operator job. Selected-record identity belongs in a subject/context panel.
  A dynamic shell title is reserved for passive object inspection where the
  object itself is the job, such as a media or tree artifact viewer
- register-entry action, request, capture, review, or receipt-producing shells
  opened from a register/control surface use `Back To Register` for the
  non-mutating footer return action. Nested step shells may use `Back` when
  returning to the previous modal step. Do not apply this wording rule to
  workflow session footers or guard dialogs.
- nested stable controls opened from a dashboard surface may use
  `Back To Dashboard` for the non-mutating footer return action
- compact request or mutation drafts use
  `width="standard" height="content" bodyLayout="scroll"` unless their
  content genuinely requires a wider bounded shell
- primary focused-control workspace shells are not compact request/mutation
  drafts. Approved main containers such as Proposal Control and Repository
  Control keep their explicit shell size unless the operator approves a
  workspace-level size change.
- guided sessions use `height="fill" bodyLayout="fill"` so their shared frame
  owns a stable body and bounded child regions own scrolling
- choose the smallest product-neutral modal size that gives the work enough
  space
- keep footer actions visible and unobstructed
- avoid document-level scrollbars while fullscreen or workflow modals are open
- use panel-owned or bordered-list internal scrolling for long content
- do not enable internal scroll chrome for short dashboard/list content that
  already fits its panel; omit `TerasList.fit` and `scrollHeight` in those
  cases

## Panel Rules

Primary workflow action panels use `treatment="rail"` with a semantic `tone`.

Give a full primary workflow panel a short description of what the operator
is deciding, what the result means, or what to do next. For a confirmed result,
point to the updated record or the next action. The description should add
information beyond the title and status.

Give a full reference or inspection panel a short description that explains
what the operator can verify or which limits apply to the evidence.

Use rail treatment for selected workflow context, current required move, gate
or readiness review, apply/record action review, selected-value inspectors,
workflow progress, and panels that decide the next workflow move.
Use the info rail when the selected record or event inspector is a primary
panel. Keep that panel in place before selection and render the shared
`TerasEmptyState` in its body with a short selection hint. Use its fill
treatment when the inspector reserves the full region. Replace the empty box
with the selected content in place so the timeline or list remains available.

Use `treatment="state"` with a semantic `tone` when a panel body itself tracks
editable, evaluative, or actionable state but is not the primary command cue.
Use the info tone for a supporting workflow form or prerequisite panel that
needs the standard blue outline. The state treatment keeps the neutral
background while distinguishing the working panel from the surrounding facts.
Use the same outline for a selectable timeline when it drives an adjacent
inspector. Give the timeline and inspector distinct headings so their jobs
are clear.

Use `treatment="neutral"` without `tone` for facts, read-only detail, source
context, status summaries, queue/list bodies, activity/history content, and
supporting context that does not own or track the next move.
Keep the field-level state and action visible where the operator needs them.

Give a prerequisite owned by another workspace its own labeled panel when the
operator needs an action there. Report the state the current source can verify,
link to the owning workspace for the next action, and use distinct headings
for the prerequisite, work summary, and readiness. Use content fit for a
readiness panel that only explains a blocker. If the next form depends on the
prerequisite, preserve any draft and show the inputs when they become usable.

Every direct operation-domain `TerasPanel` consumer declares `frame` and
`treatment` explicitly. Treatment follows content semantics rather than visual
position.

Panel content must be grouped by meaning. Avoid separator-only content, flat
fact piles, stretched tile actions, and prose-only panels.

Use `TerasPanel collapsed` for header-only or title-only panel states that
should keep shared collapsed padding and zero-gap treatment. Domain CSS must
not recreate collapsed panel padding.

## Action Rules

The current required move must be visible in content, not only in a footer.

`TerasActionButton` is the standard command button. Dialog footers, workflow
footers, register row actions, and first-class mutation controls use this
button directly; Teras does not keep a separate dialog-button alias.

Use `size="icon-compact"` and an accessible name for icon-only commands in
dense toolbars. This size uses compact button typography and a 2rem minimum
inline size. A toolbar that already has a narrow layout can set
`--teras-compact-icon-min-inline-size` on its action row at that breakpoint.

`TerasActionRow` owns action alignment. Use it for footer and panel action
placement instead of local flex rows.

`TerasPanelActionLayout` owns compact panel header/action pairing. It is a
placement primitive, not a command button.

`TerasUtilityButton` owns contextual utility controls such as view, export,
expand, or open-log actions. Use `variant="emphasis"` for first-class panel
utilities and `variant="subtle"` for low-emphasis toolbar utilities. Use
`TerasUtilityButtonGroup` only when a utility grid is the approved layout.

Panel action rows:

- use natural-width shared buttons
- sit after the content
- keep normal panel bottom padding
- align primary actions to the right
- use action-specific labels
- show unavailable mutation actions with disabled and visibly muted treatment

Group panel actions in one final row after all facts and optional details.
Keep peer inspection actions equal in size and emphasis. A field or tray can
keep an action beside the specific item it operates on. A panel action does
not need a tray of its own.

Guided-session footers carry session navigation plus the contextual
continuation action. They do not replace in-content readiness/action panels.

## Field Rules

### Text limits and counters

Inspect both single-line inputs and multiline text areas, including later
steps, edit dialogs and advisor drafts. Identify the field's real limit,
counting unit and whitespace rule at its receiving service. Avoid arbitrary
limits on searches or editors. Decide whether the user is writing content
for a record or using a temporary control.

- Search boxes, filters and temporary lookups enforce their real limits
  without a visible limit, character count, countdown or empty helper row.
  Keep the label, search controls and results aligned. Check the empty,
  populated and full field. A result total describes the matches and may stay.
- For text users save or submit as record content, keep the label stable.
  Below each limited field, use its helper slot for a
  small, accessible count such as **85 / 120 characters (35 remaining)**.
  Count words only for word limits. Show the count from empty to full.
  Associate the helper with the field and update
  it on edits, paste, replacement, deletion and accepted suggestions.
- For new text stop at the limit. Insert only the part of a paste that fits,
  preserve text outside the selection and allow correction at the limit.
  Count complete characters using the agreed unit. Verify the same boundary
  on the server, including direct submissions and non-ASCII text.
- Preserve original text on restore, import or uncertain submission. Show
  how much needs removing, permit correction and block a new submission until
  valid. Resolve any earlier submission before offering another attempt.
  Document any workflow that must preserve an oversized draft during editing
  and verify its warning and disabled submit action.
- Test empty, just below, exactly at and beyond the limit in the rendered
  field. Check typing, paste, replacement, accented text, emoji, whitespace,
  keyboard navigation and recovery. Verify helper placement when text wraps
  and the accessible name and description with a screen reader or browser
  accessibility tree. Field-specific limits belong in the domain contract.

### Field appearance

Text fields with optional prefixes, note fields, text-list fields, and select
fields use Teras-owned field chrome.
Domain CSS may place fields in local layout, but it must not restyle the field
button, input, textarea, prefix token, hover, focus, disabled, or menu
treatment.

Use `TerasSelectField` with `treatment="primary"` and the appropriate neutral
tone when a workflow needs a select control to behave as the primary choice in
that step. Do not create a local button-looking select by targeting field
internals from a domain stylesheet.

Use the Teras field props for product-neutral pressure:

- `accentRgb` for an approved local subject accent, such as tree-node kind
  color
- `density` for compact or editor-sized fields
- `fill` when a note field should consume an explicitly allocated flexible
  body slot
- `spacing` when a field must sit in an existing panel rhythm without adding
  its default top offset

Use `TerasTextField` with its `prefix` prop when the editable text has a locked
prefix and an editable suffix. Do not recreate that split with a local
label/input grid.

Pass a read-only pill such as **Edited** to `TerasNoteField` through `status`.
Teras aligns it to the trailing edge of the label row and includes its text in
the field's accessible description.

Use `TerasFieldGrid` for horizontal field grouping and `TerasFieldStack` for
vertical field grouping. Use `TerasFieldStack fill="middle"` when a
form has fixed-height fields above and below a flexible editor or note field.
Do not recreate that fixed/fill/fixed field-stack behavior in domain CSS.
Use `TerasFieldStack minimumHeight="editor"` for an editor that needs a
viewport-aware minimum inside a scrollable pane. The minimum is 48% of the
viewport height, bounded by 24rem and 34rem. The pane owns overflow when the
workspace is short.
Use `TerasFieldStack overflow="auto"` when a bounded content region must own
its scrolling. Keep natural heights for static event and receipt content. When
the stack has a designated fill child, keep the note or editor scroll within
that child.

When a workflow uses a note field as its main content, give the field the
remaining height inside its panel. Use `TerasNoteField` with `fill` for the
editor and its shared read-only state when the same control is locked. Use the
default dark `TerasReadoutField` with `scrollHeight="fill"` for formatted
recorded text in that slot, including History inspections. Keep long notes
scrollable inside the field and the surrounding controls reachable.

## Choice And Rail Rules

Use the `TerasStatusPill` count size for compact counts beside disclosure
titles. It provides the minimum width and smaller type used by Context Sources.

Use `TerasSelectableRow` for compact option selection when a row needs a label
plus optional detail and optional status. The primitive owns selection,
disabled, hover, focus, and tone treatment. Its parent owns list, tray, grid,
and spacing geometry. It is not a metric card and not a final
workflow-decision group.

Use `TerasChoiceGroup` when the operator is selecting one decision from a
small peer set, such as disposition route, recovery action, movement target, or
prototype lifecycle decision.

Use `TerasDecisionGroup` for the Context Decision treatment. Each option
shows its consequences alongside a Select, Selected or Locked badge. The group
exposes selection through `aria-pressed` and disables its options in read-only
views.

`detail` and `status` are optional. If `status` is omitted, the trailing status
is hidden. If `detail` is omitted, the row remains one-line. For a row that
opens record details, `showChevron` supplies the bare navigation arrow. It
brightens on hover and keyboard focus and is omitted from disabled rows. The
`status` slot is for actual state. Use `TerasRailButton` when a status or
metric rail is first-class clickable content.

Accepted rail-button variants:

- `variant="status"` for a clickable status rail with label, detail, and status
  pill.
- `variant="metric-split"` for a clickable rail where the metric/count is
  first-class content.

Record-control summary status signals are internal to
`TerasRecordControlSummaryPanel`. They are not part of the public action
primitive API.

## Register And Filter Rules

When a domain has multiple records, use a standard register or list before deep
workflow work.

Registers own search, material filters, row status, source facts, one clear
row action, bounded internal scrolling, stable column intent, compact row
actions, and long-value handling.

Registers must not own final workflow decisions, multi-step mutation drafts,
receipt history, unrelated panels, or duplicative gate columns.

Search and filters use the shared grouped filter treatment. Search and filters
sit in one aligned toolbar without a redundant label above the search field.
The shared filter group supports up to three filters unless a new variant is
approved.

`TerasRecordTable` is the table foundation. Domain tables must use a named
profile instead of local table chrome when the profile applies:

- `profile="register"` for record registers with a primary record column,
  optional secondary/evidence columns, one status column, and one row action
- `profile="value-matrix"` for configuration/control value tables such as
  catalog current values, where the primary value column gets the working
  width and status, metric, and action columns stay compact
- `profile="inventory"` for dense technical inventory tables; current native
  inventory tables remain pre-baseline migration targets until their owning
  surface is picked up

Table columns use product-neutral intents: `index`, `primary`, `secondary`,
`evidence`, `status`, `metric`, `action`, `technical`, and `chips`. The table
primitive owns standard width, alignment, vertical rhythm, hover, selected
row, keyboard focus, sticky header, compact density, and scroll frame behavior
for those intents. Domain code supplies display-ready cell content, row ids,
selection handlers, action handlers, and source-specific projection only.

Use the title treatment for the record name, including names with no
description. Render standalone facts such as Route and Visibility as
regular-weight cell text.

Every table supplies a stable, human-readable `ariaLabel`. It identifies the
register for assistive technology and scopes its optional column-width
preferences. Do not include record ids or user-entered content in that label.
Primary columns receive spare width before compact status and action columns.
Cell gutters keep neighboring values separate; narrow viewports scroll rather
than squeezing controls or splitting status labels.

Resize dividers sit between columns; the table's outside edge stays anchored
to its frame. A divider transfers width between its two neighboring columns,
so the final column resizes from its left divider. The table fills its frame,
including with older saved preferences and after viewport expansion. Minimum
content widths may still require horizontal scrolling on narrow screens.
Use Left/Right arrow keys for 10px adjustments (Shift for 50px), and double-click
or press Enter to restore responsive defaults for the neighboring pair. Escape
cancels an active drag. Minimum widths preserve readable headers and controls.
Preferences survive paging and reopening in this browser. They contain only
static column keys and numeric widths; storage failure must not block the table.

Domain CSS must not recreate table shell, sticky header, row hover, selected
row, action-cell alignment, status/metric column alignment, index styling, or
profile-owned column widths. Domain CSS may place a table in a local grid or
choose a product-neutral table profile and density.

## Summary And Status Rules

Summary cards are allowed only when the counts are meaningful. Do not show
placeholder cards to preserve a shape.

Workspace status signals are global read-model posture only. Current accepted
signals are:

- Backend
- Projection
- Write Path
- OOS

Clickable status opens only scoped detail. Workspace status must not show
selected-record facts, route choices, workflow history, or package-specific
receipts.

## Selected Context Rules

Primary register-side selected panels use the grouped `TerasSelectedPanel`
primitive.

Use:

- `variant="compact"` for focused control surfaces such as Proposal and
  Repository, and for Prototype while it is admitted as a focused control
  modal
- `variant="rich"` for Delivery-style package register side panels

Hub selected-context panels are not register side panels. They keep the
hub-owned panel/header shape and may use `TerasMetadataList` with
`shape="line"`, `treatment="chip"`, and `wrap` when identity chips are needed.

Reusable metadata remains available through `TerasMetadataList`. Required
action content inside a register-side selected panel is supplied through the
`TerasSelectedPanel` action model; required action content elsewhere uses a
rail-treated `TerasPanel`, `TerasPanelHeader`, and `TerasActionRow`
composition. Do not hand-assemble either shape into a primary register-side
selected panel when `TerasSelectedPanel` applies. Metadata must be projected
as structured `items` arrays, not JSX fact children. Domain JSX should receive
those arrays from a typed view-model/helper function rather than constructing
`items={[...]}` or raw `.map(...)` metadata rows in the render path.

`TerasCompactSummaryPanel` owns the compact rail summary treatment used in
Session Handoff. It pairs a framed subject and three-column fact grid with one
related action beneath the facts and a primary and secondary action beside it.
The workflow supplies the heading, facts, action labels and callbacks.

Metadata items may supply optional trailing `actions`. Teras keeps the label,
value and detail in the left column and aligns the action at the far right.
Rows without actions retain their existing layout. An inspection action uses
an action-only label; the result remains a separate value or status pill.

`TerasTechnicalDetails` uses a native disclosure and a bounded scrolling
body. Use `TerasFactTable` for compact two-column facts with the same dark
treatment as `TerasDialogMetadata`. Keep each value, action, status color
and work link with its label. Keep separately emphasized status cards, identity
chips and form inputs in their original roles. It preserves keyboard-native
expansion and exact reference wrapping. Current health, warnings and required
actions remain outside the disclosure. Apply the metadata visibility rules
below to both panels and dialogs. The dashboard's inline Focus Center, Governance Activity, Agent
Context and Capacity Monitor retain their established treatments.

The same disclosure may include domain-owned technical editors or receipt JSON
after its metadata. Those children retain their original fields and authority;
expanding the disclosure does not validate, approve or submit them. Empty
metadata is omitted when the disclosure only contains those editors.
Render an editable identifier as a labeled field with its own help and
validation. Pass the field as a child of the disclosure. Reserve metadata
rows for recorded values. Check each state with the disclosure open.

## Operation Hub Rules

Use `TerasHubFrame` when a domain hub follows the selected-record,
current-required-move, current-status, progress, and receipt/archive shape.
The frame owns the two-column hub skeleton, hub panel slot sizing, and progress
step-list spacing. The consuming domain owns the selected-record projection,
status facts, current move, step availability, command routing, and history
target.

Do not recreate hub grid, hub column, hub action panel, hub progress panel, or
hub step-list chrome in domain CSS when `TerasHubFrame`,
`TerasHubPanel`, and `TerasHubStepList` fit.

Use `TerasProgressStepList` for workflow step strips when the domain renders
more than one workflow step. The list owns selector spacing and may use the
fixed-column `columns` variant for approved workflow-shell strips. Use
`TerasProgressStepSelector` directly only for specialized hub composition where
the hub primitive owns the list container. Domain CSS must not target the
selector's internal button, title, or detail elements.

## Progress And History Rules

Progress panels show primary workflow steps only.

Hub history appears as a separate receipt/archive action panel, not as a
mutable progress step. Active workflow sessions may expose history as a
read-only route after apply/record completion.

Progress labels stay simple:

- `Current`
- `Next`
- `Locked`
- `Done`
- `Archive`

Connector chrome is for active workflow step strips only. Hub progress panels
do not use connector chrome.

When a two-zone workflow step needs a separate readiness or confirmation
panel, place the content-sized Teras rail at the top of the right zone. Keep
the blocker, its explanation and its resolution action together. Give the
editor or recorded notes panel below it the remaining space. Use green for a
result confirmed by the owning record. Pending work and unmet prerequisites
show their current status and the action available to the operator.

At a handoff review, show the decisions already recorded, the destination
and the relevant prerequisites before submission. After confirmation, keep
the recorded review available in the same composition and link to the exact
receiving record when the owner provides it. Recorded workflow and History
views preserve inspection, navigation and evidence links in read-only mode.

## Setup And Readiness Rules

Use a setup/readiness composition when a workflow must start from a preset or
support profile, review several requirement rows, edit row state out of order,
and understand generated outputs before recording the move.

Build that composition from shared primitives:

- `TerasSelectField` or `TerasChoiceGroup` for the profile decision
- `TerasList` and `TerasStatusItem` for requirement/readiness rows
- `TerasSelectableRow` only when a requirement row itself is selectable
- `TerasContentTray` or `TerasMetadataList` for bounded generated output
- `TerasWizardPanel` for the owning workflow panel

The consuming domain owns:

- source read model
- draft state and dirty comparison
- row state semantics
- command and receipt handling
- guard behavior when draft edits are not recorded

Do not recreate setup rows, selected-row inspection, or generated-output
chrome in domain CSS when these shared primitives compose the required shape.

## Draft And Guard Rules

Editable workflow steps use parent-owned session draft state. Use the shared
close guard when the requested navigation would discard operator-entered
changes. Honor the original destination after confirmation. Recorded,
read-model-projected, or source-projected steps become read-only.

Do not reinvent a domain-local dirty guard when a shared Teras or Delivery
workflow guard already fits.

## Advisor Rules

Advisor panels are not default Operation Workbench furniture.

Use an advisor only when the step has a concrete draft-assist job, the context
boundary is explicit, output remains operator-reviewed draft state, and the
advisor does not compete with modal actions.

## Activity Log Rules

Structured runtime, apply, command, and receipt events use `TerasActivityLogPanel`.
When a log needs a larger readable view, pass the panel's `fullLog` option so
Teras owns the `View Full Log` affordance and dialog composition.

For a selected operation whose owner returns plain-text output, use
`TerasReadoutField` with `format="literal"` and a bounded scroll height.
Teras preserves indentation and line breaks and wraps long lines within the
readout. The caller displays the owner's truncation signal alongside it.

The activity-log primitive owns its internal full-view composition. Do not
nest a second `TerasActivityLogPanel` inside a `TerasDialog`, because the modal
already owns the title, description, and actions. Domains provide rows,
full-view facts, and optional export actions through `fullLog` only.

History/archive timelines use `TerasTimeline` plus `TerasTimelineItem`.
In a history panel, keep the event count in the header and give the event
list the space below it. Keep event facts in the inspector. Do not put a
permanent table of source availability above the list.

- With a complete read, use the header description for selection or scrolling
  guidance. Show zero only after confirming that the history is empty.
- When only part of the history loads, keep readable events, scroll position
  and selection. Use the same framed `TerasReadNotice` as Governance Activity
  above the events. Name what is missing. Keep the heading free of errors
  and controls. Offer recovery inside the frame only when the failed read
  can be repeated. The same rule applies if older events fail to load.
- When tracking is off, use an amber notice without a retry. If the sources
  that are enabled returned no events, name what was checked and omit the
  overall count. Keep independent checks in their own panels.
- If a read fails and no events can be shown, center `TerasReadFailure` in
  the timeline body. Explain the missing coverage and offer the applicable
  recovery. Omit the count. Clear affected data on access loss.

Receipt and archive metric collections use `TerasStatGroup` plus
`TerasStatItem`. Domain CSS may place the surrounding panel but must not
recreate row, list, stat-card, scroll, or responsive grid chrome.

Summary metrics use `TerasSummaryCard` and `TerasSummaryCardGrid`. The
`prominent` variant is the approved larger compact-control summary-card shape;
do not introduce domain-named summary-card variants for Proposal, Repository,
Prototype, or future compact controls.

When a summary metric maps to a register filter, make the summary card a
keyboard-operable toggle with a visible selected state. Keep the label and
value aligned with the passive card, including while the count loads. Card
activation and the filter control must select the same value. Activating
the selected card clears that status filter. Keep search and other filters
and return the register to its first page when the status changes. Give grouped counts and
totals with exclusions explicit filter values that match their membership.

Count across all matching register pages under the current search and
non-status filters. Applying a status filter must leave the other summary
counts and the last known source status visible for that same scope. Show the
loading state in the register when the rows require a new read. Apply local
filters immediately when the register already has the complete dataset. Use
the register's authoritative status rules and read compact counts without downloading all
rows to the browser.
Use passive cards for metrics that have no matching register filter. Show a
loading or unavailable state until a complete count is available. Check these
behaviors during every register walkthrough, including grouped statuses,
empty results, and pagination. Verify data scope and the cost of each state
with the [read walkthrough](register-read-model.md#walkthrough-checklist).

Non-summary card collections use `TerasCardGrid`. Do not create surface-named
card grid wrappers such as dashboard, proposal, repository, or prototype card
grids when the grid only arranges neutral Teras cards.

Framed content sections use `TerasContentTray`. When a description and an
action or filter appear together, the tray groups the label, title and
description by default. Keep 0.34rem between title and description regardless
of control height. The control sits to the right and wraps below the text
when space runs out. Long names must wrap within the text column. Reserve
`actionsLayout="header"` for headings without a description. Use
`actionsLayout="inline"` to retain the same grouping when a description
is optional. Long forms use full-width fields with their own labels and help.
Check the rendered gap, wrapping and control position with each available
action state, including any retry or follow-up step.
Use the compact kicker for a short label in an inline tray. Tray kickers and
metadata card labels use 0.56rem text and 0.14em letter spacing. Metadata card
values use 0.8rem text. Metadata card descriptions and tray descriptions use
0.72rem text.
Preserve the established text hierarchy when moving a control into the
inline layout.
Use `TerasTrayStack` only for
arranging trays or related content; it must not become a second framed content
primitive. Status facts are structured data and should project through the
owning status surface or `TerasMetadataList`, not through a separate
status-fact component family.

## Dialog And Modal Rules

Use `TerasModalShell` for first-class surfaces, workflows, request surfaces,
and action surfaces. These surfaces own a stable header/body/footer contract
and may change operational state.

Use `TerasDialog` for secondary overlays: passive details, reference
inspectors, guard prompts, archive/history viewers, log viewers, media
viewers, tree viewers, and narrow action inspectors. Callers select dimensions
with the product-neutral `width`, `height`, and `contentOverflow` props rather
than semantic shape aliases. Passive information, guards, confirmations, and
narrow inspectors normally use content height. Archive, history, media, tree,
and full-log viewers use stable height when they own a bounded internal
viewport.

In content-sized inspectors with list and entry views, fit the visible view
and let long lists scroll in a bounded region. Preserve the search, scroll
position, and focus when returning to the list.
Use compact width for short passive status dialogs with a few facts. When a
record has a main reading area and narrower supporting facts, use the shared
`TerasZoneLayout` with `variant="main-aside"` in the smallest dialog width that
fits both panes.

**Confirmations and results.** Decide what the person needs to know or
decide at this point. Reuse the existing dialog, status and button controls.

- For a routine reversible change, show the change in place. Avoid a prompt
  on navigation unless leaving will lose work or interrupt recovery.
- Before losing edits, ask one compact question. Name what will be lost and
  what will remain saved. Use `TerasDraftCloseGuardDialog` for this choice.
  Focus the safe choice first. Escape keeps the edits. Use a specific
  destructive action such as “Discard draft” only for real loss.
- For a single consequential action, name the affected item and the
  consequence, including anything that cannot be undone. Offer a safe
  return and one exact action. If approval needs settings, impact, a reason
  or a comparison, keep those facts together in the existing review. Do not
  add a second question after explicit approval. If the reviewed record
  changes, withhold the old action and explain how to review the new facts.
- While waiting, indicate the action in progress where it was started and
  prevent duplicate submission. For a missing reply, check the original
  request before offering another attempt. If leaving is safe, use neutral
  actions and explain where to check again. Leaving does not cancel a request.
- For a simple confirmed save or submission that needs an endpoint, use a
  compact, content-height dialog. Give it one outcome heading, a short
  explanation when useful, the readable record name and footer actions.
  Focus the heading or a safe action. Name the next destination. Avoid a
  nested result card, a duplicate badge or another prompt on reopening.
- When a separate decision remains, use the semantic rail to distinguish
  receipt from approval or activation. Name the destination and remaining
  step. Keep a verified result visible if a later refresh fails and offer
  recovery for just the failed reads. A confirmation must say only what
  the available evidence proves.

Use the selected record's readable list label or a concise summary as its
entry heading. Add a short record type label when the heading alone could be
ambiguous. Show the stored identifier as a labeled fact when relevant.
The [Technical Plan decision reader](delivery-execution-work-sessions.md) uses
a stable entry heading and a dedicated readout for the decision text.

Keep specialized wrappers only when they own behavior, not just styling. The
approved wrappers are `TerasDraftCloseGuardDialog` for dirty/leave guards and
`TerasMediaSnapshotViewerDialog` for media export/fullscreen behavior. Full log
dialogs remain owned by `TerasActivityLogPanel` through `fullLog` or by
`TerasActivityLogDialog` when a caller already owns the open state.

### Dialog metadata

Use `TerasDialogMetadata` for read-only facts in the body of a dialog or modal,
including the facts inside a workflow status panel.
The default is a compact two-column table with each fact's label as a row
heading. Choose `presentation="table"` when a dialog benefits from explicit
**Field / Value** column headings and adjustable column widths. Give both
layouts a stable accessible name and use a distinct label for each fact. Keep
long references readable within the table and let the table own any overflow.
When a scrolling detail pane contains a compact facts table with wrapping
values, use `fit="content"` to keep one vertical scroll area. Verify the longest
record with disclosures open. Keep independent scrolling on registers and
tables that require a separate viewport.
For a fact with a status pill, place the fact text first and use the trailing
slot to align the pill at the far end of the value cell. Reserve the full
width of the pill and its gap on every line. Wrap the value and supporting
detail within the remaining space, including long references. Keep the pill
vertically centered beside the text. Check both short and multiline values.

Compact metadata uses the shared dark table surface by default. Choose
`surface="soft"` when the softer, translucent surface fits the surrounding
panel.

Show the facts that give a panel its purpose directly in the panel. In a
reference panel these can include technical identifiers. Show a short
standalone fact with the other visible metadata.

Use a disclosure for secondary details only when their length or density
would obscure the main content. Neither the number of fields nor technical
wording alone justifies hiding them. Place the disclosure directly after
the visible information it explains. For example, show a verified repository
first, then its optional receipt references, then the readiness check. Use
the space just before the final actions for details about the whole decision.
Check that the collapsed view still shows the information needed for the
task and that the expanded view keeps the panel action row last.

A spaced panel or stack supplies the gap between its rows. A direct child
disclosure must not add a second top margin. Check the distance from the
previous row to the summary and from the disclosure to the following row
both closed and expanded. A standalone disclosure in ordinary text flow
retains its own separation.

Choose `presentation="cards"` for a small group of facts that each benefit
from emphasis or carry supporting text or an adjacent action. Cards use the
existing Teras metadata grid. The dialog chooses the presentation. When a fact
reappears in another step, use the same label and meaning.

Keep status, warnings, confirmation prompts and primary actions in their
existing Teras panels and action rows. The metadata presentation applies to
the facts beneath those panels. Apply this rule as dialogs enter consistency
review. Review Blocker is the table reference for the draft, confirmation
and result.

This rule also applies to dialogs opened from the Primary Console. Inline
Primary Console cards retain the dashboard treatment.

Use `TerasSubjectCard` with `treatment="accent"` for a selected subject that
needs gentle emphasis in an editor. Status can sit at the trailing edge of
the subject summary. Use shared section spacing between the card and the
following group of fields. Use the semantic rail treatment for decision,
blocker, and result panels that carry the primary cue.

Use the shared amber work reference for the type and number in a title or
labeled fact, such as **Epic #712**. Keep the work item name and unnumbered
draft labels in the surrounding text style.

For a prominent blocker, confirmation or result, use the shared rail panel
with a written status and the corresponding tone. Review Blocker uses amber
for the blocker and confirmation, green **Applied** when the owning record
confirms the change, and blue **Recorded** when only the receipt is available.

## Promotion Rule

A local component is a Teras promotion candidate when:

- two or more domains need the same shape
- the shape is product-neutral
- the state contract can be named without domain language
- the component can accept domain data through props instead of imports
- the visual behavior can be guarded by preview or focused tests

If a new primitive or variant is needed, pause for discussion before
implementation.

## Text source fields

Epic 1323 extends Teras with the operator-approved lightweight code/diff field
and neutral local file picker. Both Prototype app/design and ordinary Delivery
consume these primitives through the shared source workspace. `TerasCodeEditor`
owns keyboard search, undo/redo, highlighting, byte-preserving text edits and
read-only/diff presentation. `TerasFilePicker` owns only the browser picker
control. Neither owns import policy, source scope, requests, credentials,
private draft state, model invocation, acceptance or Git delivery. The shared
workspace and domain adapters retain those responsibilities. See
[`source-editor-and-import.md`](source-editor-and-import.md) for the operator
procedure and evidence boundaries.

## Sources

- `operation-workbench-contract.md`
- current console Teras component implementations in the source tree


Delivery evidence registers keep a readable minimum width instead of collapsing
auto-width evidence to a few pixels. Value matrices also preserve readable status,
usage and action columns; their existing table frame owns horizontal scrolling.
Selector rails keep natural row heights and expose full catalog descriptions in
the selector title. Surface-status signals wrap into fewer columns as their panel
narrows. Primary/side layouts scroll when their content minimums exceed the view.

Form stacks without a fill child keep natural row heights. A scroll-constrained
dialog must not compress a source-owner list into the following input row.

`TerasTimelineItem` can be selectable for an adjacent details panel. Selection
uses the whole row, with keyboard access and a visible selection state.
It also accepts optional `evidence` content below its narrative, such
as the existing `TerasTechnicalDetails` disclosure. Domain callers retain exact
source references there without flattening raw metadata into the main event row.
Existing timeline items retain their presentation when no evidence is supplied.

`TerasTimeline frame="contained"` uses the same boundary and inset spacing as
the contained list pattern while retaining timeline semantics and scrolling.
Use the contained frame for selectable timelines. Keep a clear boundary on each
row and distinguish the title from its quieter supporting text. A selected row
retains its emphasis on hover and keyboard focus. When the timeline fills its
panel, let the list scroll inside its frame without a second scrolling wrapper.
For every selectable row, show the full date (DD/MM/YYYY) above the 24-hour
time (HH:mm:ss). Use semibold monospaced digits and retain the source
instant in the time element. Place the narrative in the flexible middle column.
Align the status pill at the right edge in compact and wide panels alike.
Use the same day-first date and clock in the associated event details.
Passive timelines retain their existing presentation.

### Register primary-column containment

Register tables use the existing 16.75rem primary-column hint even without
an evidence column. Automatic layout distributes available space while keeping
secondary/status/action columns readable. The existing table shell owns any
necessary horizontal scrolling. Inventory/value-matrix profiles retain their
existing minimum widths and sizing rules.


### Register footer and column sizing

Register switchers use the shared segmented control. The containing action row
owns switcher alignment.

Register paging uses the compact record-metadata text pattern for ready, empty
and pending ranges, matching Proposal. Its footer stays outside the table scroll
region and adds spacing without another divider. Numeric summary values stay
numbers or an explained em dash; status prose belongs in status/help content.

Register columns use automatic table layout with primitive-owned width hints.
Technical/evidence columns retain a readable minimum; domain code does not set
column widths. Keep any necessary overflow inside the table region. Long purpose descriptions can reuse the existing
`value-stack` two-line preview while retaining the complete text in record details.
Environment surfaces compose these patterns without local CSS.


### Focused section editor

`TerasSectionEditorLayout` places a compact desktop navigation rail beside an
editor. Below 1450px the area selector and section selector share one row, leaving
room for fields in short desktop windows. `TerasSurfaceNavButton`'s explicit
stacked layout wraps full labels in narrow rails; its existing inline layout is
unchanged. Use shared field grids for scalar controls, inspection sections for
nested structures and named entry trays for repeated values. These patterns do
not impose wizard ordering, validity or approval semantics.


`TerasConceptFlow` renders a labelled conceptual relationship diagram using
ordered cards and arrows. It has no selection, progress or completion states;
examples must be visibly distinguished from actual workflow data. Content Tray's
`descriptionFormat="lines"` preserves source prose line breaks without changing
the default flowing-description treatment. These shared presentation extensions
do not introduce workflow authority.

Technical Plan uses the existing `TerasPanelStack` medium minimum and panel-owned
scrolling for its action/advisor column. Compact advisor feedback places the
notice and Undo in one row, with evidence below; additional history actions retain
their controls in a bounded feedback scroll region. Compact spacing protects the
composer while keeping both panel boundaries visible in the normal short-window
state. No new sizing token or workflow authority is added.
