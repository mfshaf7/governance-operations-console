# Primary Console operation and maintenance

Operator-approved owner maintenance preserves the Command Center, monitor,
agent, account and Activity interfaces. The existing Console design profile,
source responsibility rules and native Teras modal foundation remain binding.

## Operator interpretation

- Source loading is distinct from owner failure. Incomplete initial reads cannot
  claim an outage, a zero workspace total, or current executable routes.
- Monitor observations identify their source and coverage. No-alert text must
  reflect connected components. Agent path reachability does not prove model
  entitlement, approval or a successful generation.
- Workspace Pulse summarizes projected work, not whole-system availability.
  Retained failed operations keep their owner state, timestamp and exact next
  action. A newer successful operation cannot silently supersede another intent.
  Historical diagnostic failures and exactly revoked source-authorisation
  attempts stay inspectable without becoming current blocked work. Primary
  attention and Environment readiness share the current-work selector; an
  unrelated newest success cannot hide another unresolved workflow failure.
- Pulse and Focus use matching category colours for known work: actions and
  follow-ups blue, reviews and decisions amber, blocked/recovery work red.
  Urgency remains an explicit label and ranking input. Freshness metadata uses
  reliability colours; incomplete coverage keeps its own warning and qualifiers.
- Priority details/actions follow the filtered queue. No match has no actionable
  selected priority.

## System Health recovery

Open System Health, select a service in Services or Events, and choose
**View recovery guide** below the troubleshooting summary. The guide
explains what to check for that service and what information to share
with an administrator. **Open Health advisor** in the troubleshooting
panel footer opens the advisor in the right zone. **Back** restores the
troubleshooting view at the same service and returns focus to the opener.
Ask a troubleshooting question to use the selected service’s observed
readiness, recent events and recovery guidance. The Console binds those
observations on the server. A disconnected preview keeps the question field
visible with sending disabled. Under **AI connection**, **Open Agent
diagnostics** shows the service observation and the open panels in this
browser. **Inspect** opens one panel’s activity and model information.

In Events, select **Startup and recovery** and choose **View startup
recovery guide** to interpret the last recorded attempt. These read-only
guides ship with the Console UI and open without an external document or
service request. For customer packaging, provide a local copy of the
startup guide and verify it opens with the Console stopped.

## Governance Activity

The existing inline panel and Activity History share display projections over
unchanged canonical events. Show a readable action, the known subject type/name,
result and source. Do not invent project names, accepted decisions or causal
meaning from a hash. Exact identifiers and original summaries remain inspectable
as technical evidence and in JSON export.

Recent activity shows up to eight events. It leaves out routine checks of
saved records, such as retrieving a past approval. Failed, blocked and stale
checks and checks requiring action remain eligible for the timeline.
Visible tabs refresh every 20 seconds without
overlap. Unchanged events reuse the last validated response in memory. Source
status is checked again on each refresh. Expand **Technical evidence and
original record** for one authenticated detail read. A failure there can be
retried independently.

Each event shows its outcome on the right. **View all activity** opens Activity
History. Under the event count, select **Include record lookups** to see
when the system checks a saved
record, such as a past approval. The box starts unchecked on each open. It
applies to the history results and their export. Changing it starts at the
first page, keeps the other filters and leaves recent activity unchanged. Search by name, action, ID or
reference and narrow by source, outcome and time. Choose the last hour, 24
hours, 7 days or 30 days, or enter a custom UTC range. **From** includes the
entered time and **Before** excludes it. The upper bound is fixed when opening
history or changing the time range. Reopen history for newer events.

The Console merges independent source pages in chronological order, advancing
only through consumed events. Workflow and governance services filter by time.
The Console searches readable labels and safe references across bounded
windows. Scroll to the end of the Event timeline or reach its final event
by keyboard to load older events. If the first page fits without scrolling,
History checks one more page automatically when available. If there are still
too few matches to scroll or a page adds no matches, use **Continue search**
below the results. A failed read stops automatic loading until you retry.

A response contains up to 25 matches. The browser retains up to 200, removing
newer matches first as older ones load. **Export JSON** includes
the displayed matching events, selection, coverage, number removed and whether
there are older pages. Source counts describe reads and can differ from the
visible count.

A partial result identifies affected sources. Available records can still be
paged while coverage stays consistent. Truncated reads stop advancement. A
failed continuation keeps the previous view and offers **Retry**. Reopen
history if coverage has changed. Losing access clears both views and disables
export until a fresh authorized read. Browser requests carry bounded selectors
and opaque positions. Credentials and service addresses stay on the server.
Each service remains authoritative for its own events.

## Recent AI activity

The fixed Agent Runtime dock keeps its footprint. Recent AI activity replaces
the default open-panel roster with a bounded task/result list and History
dialog. Opening a row inspects that same history selection. Runtime Status
retains the original open-panel diagnostics and individual presence inspection.

Configured operation reads OOS's bounded AI history API. The list contains
actual requests, including retained Agent Console invocations and native Work
Design/Refinement advice from recording onward. Source coverage and missing
legacy metadata remain explicit. Opening an advisor alone is not an activity.
Requests show working, completed, failed, cancelled or unconfirmed interrupted
outcomes independently of connection and panel-presence status.

History provides request facts and the original available evidence references.
Open related item appears only for an admitted workspace target and recorded
owner identity. Local draft fragments and older requests without such metadata
remain inspectable without a guessed record link. Completing a request does not
accept its draft or advance the owning workflow.

Earlier activity replaces a bounded page; a failed read retains that page and
retries the same cursor. Latest / refresh returns to the current owner window.
Background refresh is non-overlapping, visibility-aware and abortable. Failure
retains previous recorded rows with an unavailable/stale explanation. Read
controls never run or repeat a model request. Explicit current disconnected
preview uses labelled examples; connected/failing owners never substitute them.

The implementation stays local and uncommitted with the UI review batch.
Commission OOS before the dependent Console through the existing acceptance
path before reporting the new activity feed as live-qualified.

## Layout and interaction

Reserve the fixed dock lanes at every supported desktop width. Existing panels
reflow below a 1200px usable stage: the existing side columns and selected
detail must fit together without covering monitor tabs or list rows. Verify
selection, switching and deselection as well as the unselected panel. Runtime
detail facts and source references wrap without truncating original values. Long identifiers
must wrap inside their content containers in both inline and history views.
Expanded agents reuse the existing native modal foundation while preserving
session/controller state and the existing compact appearance. Workspace-hosted
floating agents retain their existing portal behavior.

Monitor tabs expose tab/tabpanel relationships and arrow/Home/End navigation.
Native expanded-modal focus, Escape, return focus and background containment
must work for keyboard and pointer users.

## Qualification

Dock space is reserved once by the Console frame; the command header and
Workbench launcher reflow within the remaining stage. Registers retain all
columns through their existing bounded scroll pattern. Evidence cards retain
their content height, and environment readiness, capabilities and history use
one explicit scrolling content region. A selected Proposal shows a short
overview with its next action; its complete original context remains in the
Proposal Hub, details and owner-backed workflow inputs. Capture wording follows
the same live/disconnected mode as the existing capture dialog.
The Hub selected-context panel owns bounded scrolling for the complete original
description, so its final lines and metadata remain reachable with normal input.

Source review and acceptance are distinct from live qualification. Validate
projection, loading/failure, filtering and cursor boundaries, then inspect the
real accepted-source UI with short and long event types at 1200, 1440, 1700 and
1920 pixels. Check containment, mouse clicks, keyboard navigation, modal focus,
partial-history access and exact original evidence. Preserve source, save and
workflow authority boundaries. Installer and remote/team identity remain outside
this repair.

## Power-user language

Preserve precise domain vocabulary, identifiers, original owner explanations
and technical evidence. Primary copy connects the operation, affected subject,
result and available next action. Expand OOS/CGG on first explanation and state
what a reachability probe does and does not establish. Do not infer a project
name or causal explanation from a digest. Technical evidence is inspectable,
not replaced by vague reassurance. Activity History can include routine checks of saved records.
The default view keeps failures and events requiring action visible.

VMEM cards and chart legends use the compact `VMEM` label and numeric
committed/limit values. The selected detail view retains the accounting explanation.

## Verifying the primary reads

Open Source coverage and compare the current sources and routes with Command
Center. Both use the same attention snapshot. Delivery reads current action
summaries separately from the package counts supplied to the agent. A count
cannot identify a target. Missing or expired action data removes the route.
Open the responsible workspace for original evidence and full history.

The attention views keep workflow documents, child trees and resolved operation
history out of the primary response. Platform checks the entire retained window
for matching revocations before selecting unresolved work. Its original count
determines coverage. Prototype retains lifecycle confirmations and evidence
references. These views reduce browser traffic. Owner validation still reads the
underlying records.

Governance Activity rechecks sources even when events have not changed. Only an
exact match for the loaded events permits reuse. Source health, timestamps and
continuations come from the new check. History keeps its own selection when
browsing older pages. Closing it leaves the recent detail attached to a visible
row. The embedded and floating agents retain independent conversations.

## Checking primary Console reads

- AI activity separates the latest and earlier pages by operator, selection
  and source revision. A denied read clears the affected entries and details.
  A temporary outage can leave a marked stale result. Check recovery using the
  same read without resending a command.
- Runtime readiness polling stops when the tab is hidden. A slow request is
  cancelled after five seconds and polls do not overlap.
- Lifecycle summaries read at most five pages of 100. Treat a truncated result
  as a limited view. A version check may confirm that an existing selection is
  unchanged. It does not prove that the journal contains only those 500 entries.
- Governance Activity combines independent sources. Check source coverage before
  interpreting an empty search or using the export as an audit record.
