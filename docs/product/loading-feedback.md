# Console loading feedback

Use the shared Teras indicator when someone is waiting for the Console to
return an answer. Put the three amber bars where that answer will appear or
on the button that started the action. Use one visible signal per active
task. Two signals make sense only when the tasks can finish or fail separately.

## Choose the state from the request

| Situation | Where to show progress | What stays available |
| --- | --- | --- |
| First read | Put a loading label, moving bars and neutral placeholders in the primary empty area. Reserve dependent space with `placeholderOnly`. | Keep headings, filters, frame dimensions and unrelated navigation steady. Wait for a confirmed empty result before showing an empty state. |
| One button checks a field or saves a form | Keep the bars and short label inside the initiating button. Announce the complete task once. | Reserve the wider of the idle and busy labels. Keep the input and show the outcome beside it. |
| Search, filter, record or page size changes | Use the area where the new results will appear. | Preserve input, focus and navigation. Clear rows that no longer match and ignore late replies. Apply available local answers immediately. |
| Paging within the same search and permissions | Use compact feedback in the register footer while the next page loads. | Retain the verified page and selection. Disable paging until the result. Change the page number and row numbers together on success. |
| Reading more history | Place a compact signal after the last item or in the empty list when still looking for a match. | Retain earlier entries and reading position. Do not show “no records” while still searching. |
| Independent totals, checks or details | Show progress inside the summary, status panel, detail area or editor that is waiting. | Keep usable rows visible. Reserve missing counts and distinguish incomplete or failed counts from zero. |
| A sequence that locks a dialog | Use the dialog header for the current step. Keep the footer disabled without a second animation. | Preserve draft, close and duplicate submission guards. Change the message as the task changes, including when checking an interrupted save. |
| Manual refresh | Indicate progress on the refresh action or in the affected region. | Keep the last verified result when still permitted. A successful automatic background read needs no new visible interruption. |
| Failure, timeout or denial | Stop motion. Show the actual problem and available recovery in the affected area. | Keep permitted rows and drafts on recoverable failure. Remove protected rows, counts and details on access denial. |
| Waiting on a person, a settled blocker or a local switch | Use a static status and the next action when needed. | A disabled control alone gives no evidence of a pending request. |

A visible user wait needs movement when motion is enabled. Plain loading text,
a disabled control, dashes or a color change alone can look stalled. Reduced
motion uses the same label and a static signal. Never animate an idle card,
an approval that needs human action, a result that is already available or
the whole workspace for one local request.

For example, **Check repository** becomes **Checking…** while the GitHub
lookup runs. Use the shared action button with `busy` and `busyLabel` and
announce the full task with `TerasLoadingState announceOnly`. Keep a single
visible indicator. A duplicate message under the button or in the dialog
header makes it harder to tell which action is in progress. Restore the
button after success, failure or timeout. Preserve the entered value.

For a register with visible rows, pass `showProgress` to
`TerasRegisterPagination` during paging. When a first read already has
a signal in the body, leave the footer quiet. Use `TerasLoadingState compact`
in a short status line. Keep its live region outside a busy ancestor that
could defer the announcement.

The indicator is indeterminate. Skeleton shapes are visual placeholders, not
record counts. Never invent a percentage, expected completion time or successful
result. After eight seconds of uninterrupted waiting, the status announces
“Still waiting for a response.” Compact and button treatments keep that
reminder available to assistive technology without resizing the control. It does not retry, submit, cancel, time out or
change the owner's state. An existing request timeout can finish sooner.

The visible task label is announced through a polite status region; skeletons
and the decorative signal are hidden from assistive technology. Reduced-motion
preferences make the signal static and disable skeleton sweeps. Animation uses
only transform and opacity. There is no new network polling, fetch interceptor,
loading provider, event ledger or asynchronous authority in Teras.

## Where to check

| Surface | First reads and nested waiting components |
| --- | --- |
| Primary Console | Workspace Pulse metric/mood cards, Governance Activity, AI activity/history, priorities, account identity/details, resource samples and component observations. |
| Proposal | Register, totals, details, page changes, history, handoff checks, saving, checking a prior save and recovery. |
| Repository | Register/details, request, custody, lifecycle, intake, owner setup and receipt history. |
| Model Operations | Purpose profiles/details, Models & routing, provider connections, registrations, profile requests/history and local runtime inspection. |
| Prototype | Register/details, Preview Runtime, Landing, baseline/candidate promotion, movement, closure and source authoring. |
| Delivery | Workspace opening, retained Work Design, owner histories, complete work tree, closeout readiness, catalog/linking, architecture packet, execution session, source realization, completion and reviewed tree changes. |
| Portfolio | Product register, publication product/source preparation and submission, listing changes. |
| Orchestration | Workspace opening, explicit refresh, run start/recovery and run control. |
| Lifecycle Transitions | Initial owner handoff read. |
| Workspace Registry | Inventory opening/refresh, source setup, intake/classification, promotion, lifecycle changes and original-request journal. |
| Dev Integration | Profile opening/refresh, profile runtime/handoff actions, profile requests and original-request history. |
| Governed Releases | Product opening/refresh, native request/recovery and original-operation history. |
| Shared tools | Saved-work hydration/save, source workspace/text reads, local file import, code-editor module loading, snapshot decode/error, advisors and Agent Console requests. |

Surfaces bind their own booleans and source modes. Do not infer loading from
technical labels, arbitrary text or all disabled controls: a disabled action
may require approval or source recovery rather than a wait. Cancellable requests
keep their existing Cancel control.

Workspace Pulse uses the shared decorative indicator inside its existing cards.
While any initial source read is pending, cards use compact loading text rather
than full coverage paragraphs. Known partial counts and blocker/status labels
remain visible; they do not end the pending presentation. Source coverage keeps
its partial ratio while saying "Reading sources…", including when one source
responds immediately. Source failures stay explicit even while other reads are
pending. Inspectors retain full explanations, and settled cards retain their
original wording. Indicators stop when their reads settle, including failure.
A failed prerequisite read must settle its status rather than wait for a
follow-up lookup that will never start.

## Local validation

During each walkthrough, hold the response long enough to observe the wait.
Check the first read, a second read with results already shown, each step of
a write, a retry and late or denied replies when applicable. Observe the
running animation on a **visible** bar with normal motion enabled, then repeat
with reduced motion. A screenshot or a loading label alone cannot prove
movement. Verify the signal stops, the right result replaces it and focus
stays with the task. Check the status announcement and the eight-second hint.
Record the before, waiting and settled states at the agreed desktop size.


`tests/browser/loading-feedback.spec.mjs` delays browser GETs against an isolated
preview. The file includes cases for workspace openings and
checks visible feedback, completion/failure transitions, retained release rows,
reduced motion, long waits and absence of unintended writes. Transport fixtures
qualify presentation only. Use separate evidence for live operations.
The capture check holds the initial submission and subsequent status read
separately. Verify a single write, a single check, the correct busy label
and a preserved draft. The register checks cover retention and access loss.

`tests/browser/workspace-pulse-loading.spec.mjs` checks pending, known partial
results, source failures and settled states at both desktop sizes. It also checks
reduced motion and compares every loaded card's description with the original
read model, so loading work cannot silently rewrite normal status explanations.

For a button that starts a check, delay the response in a browser test.
Compare the button bounds before and during the wait. Verify one visible
signal inside the disabled button, an accessible announcement, no extra row,
and recovery after the response. Check both success and failure.

Retain the existing semantic, type, architecture and affected workflow browser
checks. New asynchronous components must adopt this same pattern when added.

Loading visibility alone is insufficient: the outer work surface and its content
must keep their accepted dimensions while the source changes. Model Operations
uses the existing filling single-region `TerasContentFrame` around its page
stack. `tests/browser/model-opening-layout.spec.mjs` samples every visible frame
during opening, delayed reads, ready/error results and page switches. Loading
placeholders must not determine the width of the surrounding workspace.

The same full-width frame surrounds the Prototype Dashboard, including retired
records with shorter historical content. `tests/support/filled-surface-layout.mjs`
samples fixed filling workspaces during the existing primary, workflow and
dashboard browser walkthroughs. It retains observations across page navigation.
Content-sized dialogs are intentionally excluded from that fill invariant.
