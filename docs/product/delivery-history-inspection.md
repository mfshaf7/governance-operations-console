# Inspecting completed Delivery work

In Delivery, select Work Design, Refinement or Execution and use its History
control to inspect retained work. Home opens the Delivery activity timeline.
Execution keeps its package history.
Intake has its own handoff archive and opens the original receipt on demand.

History uses exactly the same workflow components and layout as active work.
Work Design retains its hub, full Context Board canvas, inline/structured Build
Tree editor, selected-item fields, Review Draft, Apply Draft, History and detail
dialogs. Refinement retains its hub, Metadata Workbench, field selection and
editor, advisor panel, Readiness Review, Apply Refinement and receipt views.
Execution retains its Control Board, Family Map, ART tree and selected details.
There is no separate historical inspection interface.

Completed and retired packages are locked. History also locks browsing of an
active package. Editing, diagram changes, AI requests, finalization, review
acceptance, apply and progression actions are disabled in the original controls.
Handlers enforce the same lock. Navigation, selection, expansion, tree modes,
detail inspection and evidence export remain available. Browsing does not
autosave local sessions, rewrite metadata decisions or capture new snapshots.

Opening a hub, review plan, finalized-brief inspection or History is navigation;
it does not accept a review or run Apply. The original snapshot viewer supports
zoom, fit, scrolling and fullscreen without modifying an artifact or saved session.

History content keeps its natural panel height. Full-height scroll dialogs honor
their declared scroll body on desktop, and the same history content scrolls inside
bounded Work Design and Refinement panels. Mouse wheel and keyboard scrolling must
reach the actual events and page controls; a programmatically clickable control
does not prove that clipped evidence is usable.

An existing saved local session is read without modifying it, preserving its
canvas, brief and tree when available. Without a saved draft, the existing owner
GET supplies current ART design branches to the normal Work Design editor.
Work Design supports Epic, Feature, User story and Risk branches; the complete
ART tree, including other record types, remains in Execution. Current source
context is distinguished from an original finalized board that was not retained.
No starter branches or invented historical decisions substitute for absent
records. Refinement uses its current owner packet and matching saved session,
with original receipts retaining their own evidence identity.

The selected finalized version, rather than a newer autosave, supplies the locked
canvas and Review Draft preview. Its board, decision, note, references and time
stay bound to that version when current package metadata changes. New local
finalizations retain the complete brief view and core-card labels in the existing
version record. Older versions disclose missing text/checks/core labels; current
metadata does not fill those historical fields. A rendered retained-board preview
is not an original PNG upload. If no board exists, Review Draft shows absence,
not a generated starter thumbnail. Every brief entry uses the same availability.

Refinement retains its normal hub, steps and History when no current authoring
packet can be built. Packet-dependent sections explain missing data; History
still reads original runs, receipts and item activity. Inspection never prepares
a new handoff or replays work.

Use the existing History and detail actions to inspect receipts. Execution's
**Original Owner Evidence** opens native Intake consumption, Work Design
applications, Refinement runs and closeout outcomes. IDs, actors, times, digests
and evidence references remain original. Unavailable owner reads stay explicit;
refresh never replays work. Current package posture does not prove every stage
ran. Catalog remains the independent live metadata register.

Work Design, Refinement and Execution history share the exact-item owner read.
Trails combine actual OpenProject creation/edits/comments with original workflow
receipts. Item activity has previous/next page controls and explicit totals and
coverage; receipt excerpts keep their own bounds. A legacy item may have backend
activity but no Console stage receipts. Partial owner evidence stays visible,
with observation time and refresh. Execution's loaded-history summary does not
claim to be a complete global log. Home reports the coverage of Delivery activity independently
from the Intake receipt archive. Catalog remains independently live metadata.

This owner maintenance removes the separate inspection interface introduced in
PR142. It extends lock properties and handlers in existing components and adds
no workflow engine, snapshot store, ART scope or backend mutation authority.
Rollback reverts this Console correction and its exact composed source
acceptance through the existing commissioning procedure.

## Review a Delivery request

On the **Delivery** route, send a prepared Proposal or approved Prototype
handoff once. **Sent to Delivery Intake** shows the request title and a blue
**Awaiting review** status. This confirms receipt. Delivery still needs to
decide whether to create or link an Epic. **Back to handoff** returns to the
source. Open **Delivery → Intake → For review** to decide.

1. Choose **Review** to read the source, purpose, repository and sender.
2. Close the dialog to leave it pending. Choose **Decline** and explain why
   to close only the request. Its sender can instead choose **Withdraw**.
   The original Proposal or Prototype remains available. A new submission
   requires an explicit **Send again for review** from the original source.
3. Choose **Accept for Work Design** when Delivery should take on the work.
   Check the confirmed Epic before opening Work Design. If the outcome is
   uncertain, reload Intake. The original reviewer can **Resume acceptance**
   to check and finish the same handoff.
4. Open **Decisions** for earlier outcomes. Use **Linked Epics** for
   evidence of transfers, including links that predate decisions.

The Console reads the latest request for a single source when needed. Home
reads only pending and interrupted counts. The request list reads one indexed
page and totals together. It does not load linked Epic history for review.
The service enforces identity and decision rules on each write.

```mermaid
flowchart TD
  P[Prepared Proposal] --> Q[Send to Delivery Intake]
  T[Approved Prototype packet] --> Q
  Q --> R[Pending review]
  R -->|Close| R
  R -->|Sender withdraws| F[Decision history · original work retained]
  R -->|Decline with reason| F
  F -->|Explicit new submission| Q
  R -->|Accept| A[Recheck source and readiness]
  A -->|Blocked before writing| R
  A -->|Allowed| L[Create or link one Epic]
  L -->|Response lost| C[Original reviewer resumes same request]
  C --> A
  L -->|Confirmed receipt| D[Accepted · show Epic in Work Design]
```

## Check how an Epic reached Delivery

Open **Delivery → Intake → Linked Epics** for current and completed Epics. Search by title
or repository. Type `#38` to select exactly Epic 38. Plain numbers can match
other text. Search accepts up to 128 characters. Recorded and Unverified count
receipts for the current search, origin and repository. Choose either count to
filter the list. A link on its own does not prove a transfer.

Use **Inspect** to check one Epic against its original source.

- **Recorded** means the source has an applied transfer and matching receipt.
  For Proposals, the date and recorder come from the matching original event.
  The recording service alone cannot identify a human approver. For a
  Prototype, the trusted application supplies the receipt and operator.
- **Link only** means the Proposal and Epic name each other and the current
  Proposal has no requested transfer or receipt. **Open Proposal** shows the
  linked source. A missing receipt alone is no reason to send the work again.
- **Unverified** means the available evidence cannot confirm the transfer.
  If the records disagree, compare the originals. Retry a failed read or
  refresh changed results before relying on them.

The original repository decision and the current repository can differ.
Open **Original evidence** for the stored explanation and references.
With no matching event, leave the original date and recorder unknown.

In **Home → See full history**, select an Intake event and **Open work item**.
**Back to Home** restores the event and filters. If it is missing, select
another event. Historical receipts are read-only. New requests start in
Proposals or Prototype Studio. Shape an accepted Epic in Work Design.

After Delivery accepts a **Proposal** handoff, choose **Intake History** to inspect the
receipt for the linked Epic. Delivery can create an Epic or reuse one.
**Open Work Design** is the separate route for planning the work.

In **Lifecycle Transitions**, **Open Delivery** takes you to Execution
when an applied transition already identifies an OpenProject Epic.
A transition pointing to Intake by source opens the matching handoff
only when that source is unambiguous. If there is no exact match, use
**Back to register** and check the source. A Proposal number and an Epic
number can refer to different records. Closing a receipt opened from another
workspace returns to Delivery Home. Choosing Intake again restores the list.

### Linked Epics read path

```mermaid
flowchart TD
    H[Delivery Home activity] -->|Open work item| A[Request the linked Epic]
    P[Proposal result] -->|Intake History| A
    P -->|Open Work Design| W[Work Design]
    T[Lifecycle Transitions] -->|Applied target identifies an Epic| X[Execution]
    T -->|Intake by original source| S[Request the source reference]
    A --> B[Workflow service checks access to both projects]
    S --> B
    V[Open Linked Epics or change filters] --> B
    B -->|Same sources and valid summary| C[Return the page and both counts]
    B -->|Change or expiry| D[Read OpenProject Delivery roots in pages of 50]
    D --> E[Check Proposals in batches and verify Prototype applications]
    E --> F[Confirm source versions again]
    F -->|Unchanged during read| C
    F -->|Changed during read| R[Refresh from the first page]
    C -->|Inspect or unique exact link| G[Check one Epic and its original record]
    C -->|Unresolved link| V
    G --> I{Source evidence}
    I -->|Applied| J[Show receipt and verified recording details]
    I -->|Reciprocal link only| K[Show link and offer the original Proposal]
    I -->|Insufficient or conflicting| L[Explain the gap and withhold the source action]
    G -->|Opened from activity| H
    G -->|From another workspace| U[Delivery Home]
    G -->|From register| V
    B -->|Access denied| M[Clear protected rows and details]
    G -->|Access denied| M
    B -->|Temporary failure| N[Label retained evidence and offer Retry]
    N -->|Read again| B
```

The list and Home activity use separate reads. Activity can contain
verified events while the total remains unknown. Opening a receipt reads
one Epic and its source. A new transfer invalidates the summary. While
Intake is visible a background check runs every 30 seconds. Returning to
the tab also checks again. The last verified page remains usable during
the check. A temporary failure marks it read-only. A removed selection
gets a focused explanation. Access loss clears the protected view.
