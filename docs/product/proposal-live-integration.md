# Proposal Live Integration

## Purpose

This is the primary operator and runtime instruction surface for the Console's
OOS-backed Proposal integration. It covers Proposal list, capture, projection,
versioned commands, Delivery handoff application, Proposal-to-Prototype target
application, history, and bounded polling.

## Runtime Modes

The Console chooses one mode from server configuration:

- `disconnected-preview`: `OOS_BASE_URL` is absent. Proposal uses synthetic
  fixtures and visibly local receipts.
- `live`: the endpoint is configured. Proposal uses only canonical OOS data.
  If OOS or its credentials are unavailable, the surface reports offline and
  disables writes; it never falls back to fixtures.

## Server Configuration

Provide these values through the local or platform-owned runtime environment.
Do not expose them through `NEXT_PUBLIC_*` variables or commit concrete values.

| Variable | Required in live mode | Purpose |
| --- | --- | --- |
| `OOS_BASE_URL` | yes | OOS HTTP endpoint visible to the Console server. |
| `OOS_CALLER_SECRET` | yes | Caller-authentication secret delivered by the runtime owner. |
| `GOVERNANCE_CONSOLE_OPERATOR_ID` | yes | Verified same-origin Console session principal used to authorize browser mutations. |
| `OOS_CALLER_ID` | no | Defaults to `governance-operations-console`. |
| `GOVERNANCE_CONSOLE_OPERATOR_HANDLE` | no | Optional bounded display handle sent with operator attribution. |

The browser calls only same-origin `/api/proposals` routes. Caller credentials,
authority declarations, and operator attribution are assembled server-side.
The verified Console session principal authorizes the same-origin mutation,
while the OOS Proposal command records the authenticated `OOS_CALLER_ID` as its
machine operator. The Console must not serialize the human session principal or
display handle as OOS Proposal command attribution while the OOS Proposal
contract requires caller/operator equality.

### Capture source identity maintenance

New captures use a cryptographically random request identity so opening a new
browser or reloading the application cannot reuse a previous capture's source
reference. The current form retains that identity for submission, lookup and
retry; checking an uncertain outcome never generates a replacement identity.
Existing source references and captured records remain unchanged. A backend
duplicate-source refusal must not select an arbitrary older proposal or create
another proposal to conceal the conflict.

## Live Behavior

### Prototype incubation source home

Prototype Disposition offers **Prototype Studio**, **Existing Repo** and **New
Repo**. Studio is the recommended home for an uncertain idea: use its existing
repository for experimental source without creating a separate project repository.
Selecting Prototype from an empty/no-repository draft selects Studio; explicit
existing/new choices are preserved. Only operator submission records the decision.

Resolve Studio from current active Inventory, using canonical ref
`repo://workspace-prototype-studio` and its actual label. Stale, missing or
unavailable Inventory retains the draft but blocks recording, with refresh
guidance. Configured live mode never borrows a synthetic catalogue. Studio's
repository visibility applies to stored source.

Emit the unchanged `existing-repo` / `existing` / `resolved` custody shape.
No new repository request, source permission or non-source claim is created.
Handoff continues the same reviewed target application; capture still precedes
Landing. Landing prepares the Studio folder and separately accepts setup. A
later product repository/source graduation remains a separate decision.

Delivery retains **Not Required** for genuine non-source work. Prototype does
not offer a new editable no-repository decision; its target requires a resolved
source home. Historical decisions remain inspectable without rewriting and
cannot authorize a new unsupported handoff. Only new-repository requests expose
the request-specific Repository Control action. Existing selections proceed to
handoff review.

Record the source home in Disposition before opening Handoff. Handoff uses the
recorded route and its current repository confirmation. If the record changed
during review, refresh the proposal and review the current choice before
continuing. History keeps the original decisions and outcomes.
A no-repository decision does not project a fabricated repository-request reference.

### Source and target commands

1. The register reads `GET /v1/proposals/register`. When you open the
   unfiltered list, one request returns the first 25, 50 or 100 rows and
   status counts for up to 100 source records. If more remain, the list
   is usable while the Console finishes counting. Next starts after the
   last displayed row, even if the service already counted further.
   Search and status/source filters apply across the source backlog through continuation.
   A bounded scan can return an empty page with more results available. Use
   **Next** to continue with the same search. Source selection precedes
   linked Delivery and repository confirmation reads. Search still includes
   derived states and full source text. Missing source page metadata is a
   read failure and cannot establish an empty backlog.
2. **Previous** and **Next** replace the visible register page.
   Pagination stays in a separate fixed register footer, outside the scrolling
   table, with the current page and shown row range. Row numbers continue from
   the actual number of results on earlier pages, including sparse searches;
   changing search/filters or refreshing the first page resets that sequence.
   Overview counts cover the current search and source across the backlog.
   A count window covers up to 100 source records. The list is usable while
   the remaining totals load. If a count cannot be verified it stays unavailable.
   The Total card excludes Retired. The separate backlog count describes the
   full Proposal inventory. Continuation is bound to the exact normalized
   search/filter selection. Changed source totals or continuation anchors require
   **Refresh first page** rather than silently combining an inconsistent list.
3. Inspect, Proposal Hub and exact navigation open the selected source
   snapshot and first history page. Search checks the complete source before
   the register returns short text excerpts. **Confirm repo** means the
   repository is already linked. Open **Handoff** and follow **Open repository request**
   to finish confirmation in Repositories. This item stays in **Waiting**.
   Register summaries explicitly carry `summaryOnly: true`. Their empty
   history is an unloaded placeholder, not proof that no events exist. A summary
   cannot authorize a submission. Required moves can load an older selected record
   independently of the register page. Opening the Hub waits for verified details
   or offers **Retry** for a temporary failure and **Check access again** for a permissions problem. The current selection stays separate from page counts.

4. After opening, rows and totals refresh independently. The visible register rechecks every
   15 seconds while visible. Counts refresh every minute and after a recorded
   change or register retry. Switching status filters keeps the same counts.
   Disconnected preview uses its own local records for both paging and counts.
   Opening exact details loads the original. A change to the open record's listed revision or repository
   confirmation rechecks those details. A page in flight suppresses the timer
   refresh. Obsolete selection responses cannot replace newer ones. Transient refresh failure retains the last
   verified rows as stale/read-only with their original observation time. Identity
   denial clears retained data, including detail/history reads. **Check access again**
   rechecks register access first when needed, then reads the exact record. No configured
   failure falls back to preview fixtures.
   When linked Delivery status is unavailable, an affected Proposal shows
   **Needs source** in the unfiltered register. Counts or a selection that
   depend on that status report the failed read with recovery guidance.
5. In **Capture Proposal**, use up to 120 characters for the title and 4,096
   for **Describe your idea**. The small counter under each field shows the
   current count, limit and remaining space. Typing stops at zero. Only the
   part of a paste that fits is inserted. Select text to replace it or delete
   text to make room. Both fields require text. Character counts include
   spaces while editing. Outer whitespace is trimmed before submission.
   Capture first looks up the original Console source identity through the existing
   `/v1/ideas/lookup` route. An identical saved capture is reused. A failed precheck
   reports that nothing was sent. After an unconfirmed creation response, retain
   title, context and request ID and use **Check capture result**. Only an explicit
   not-found result offers **Retry original capture**, with identical intent.
   If the original exceeds today's limits, that verified absence returns its
   full contents to an editable draft. Shorten the text before submitting again.
   The source lookup does not claim global exactly-once creation under concurrency.
6. Triage, Disposition, and Handoff send deterministic idempotent command IDs,
   expected record version, and current source status to OOS.
7. A conflict refreshes source truth. The local draft remains available for
   operator review but cannot silently overwrite the newer record.
8. Applying a Delivery handoff prepares the canonical packet when needed, then
   submits that packet through OOS's Delivery application route with one stable
   application identity.
9. The Console reports Delivery handoff completion only after OOS returns the
   target record and application receipt. A failed application refreshes the
   canonical blocked state and remains retryable with the same identity.
   This supported application also completes Delivery Intake automatically:
   its verified receipt appears under **Delivery → Intake → History**, while
   the received item continues to **Work Design** for operator planning and
   review. No second Intake approval or automatic execution is implied.
10. An accepted Prototype route remains actionable while its handoff is merely
   `ready`; Console no longer treats packet preparation as target application.
11. The operator starts the Prototype target application from the existing
    Handoff panel. The server re-reads the current Proposal, requires resolved
    repository custody, reads the exact Prototype Studio preparation through
    OOS, and constructs the caller-, session-, execution-, and replay-bound
    command without accepting those authority fields from the browser.
12. OOS opens the deterministic `workspace-prototype-studio` review and returns
    `review-required`. Console displays its exact repository, review number,
    and head, then uses the same application identity for reconciliation or
    cancellation.
13. Console records Handoff as applied only after OOS verifies the
    human-reviewed merge, Studio readback and receipt, and the canonical
    Proposal acknowledgement. Incomplete or malformed success evidence fails
    closed without a local receipt.

### Repository requests and whole-Console reads

**Checked 20 December 2026 with Console `e41312b` and service `3c2a580`.** The [authority map](architecture/views/03-authority-map.md)
defines the roles of each system. Tests used simulated OpenProject records
for first use, edits, restart, access loss and recovery. On the installed build the register, summary,
priority list, handoff lists, original and history were checked with reads.
A simulated denial in the browser cleared the selection. Retry used the
installed service. See [walkthrough results](walkthrough-inventory.md#proposal)
for the measurements and the limits of these checks.

**Installed register, 20 December.** An unfiltered opening requests the first
page and counts together. With up to 100 proposals, one read covers both.
For larger lists the operator can use the first page while the service
counts the rest. The private summary still serves the other screens.
The register reads the original proposals.

```mermaid
flowchart TD
  A["Open the Console"] --> B["Workflow service checks access and changes in OpenProject"]
  B -->|Access denied| X["Clear the queue and search results"]
  X --> X1["Close Source and evidence and clear the selection"]
  B -->|Read failed| Y["Show the failure and offer Retry"]
  Y -->|Retry the read only| B
  B -->|First use or full recheck due| C["Read all proposals in pages of 100"]
  B -->|Edits| D["Include all records tied at the previous update time"]
  B -->|Unchanged| E["Reuse the verified private summary"]
  C --> F["Verify counts and save a complete summary"]
  D --> F
  F --> E
  E --> G["Console receives counts, up to two examples and a revision"]
  G -->|Page revision changed| B
  G --> H["Focus and Pulse request visible actions"]
  G --> I["Advisor uses counts and examples"]
  G --> J["Repo Control reads 25 requests and checks originals"]
  G --> K["Lifecycle reads one route and compares journal receipts"]
  A --> L["Open the Proposal register"]
  L -->|No filters| R["Read up to 100 originals once"]
  R --> P["Show the first 25, 50 or 100 rows"]
  R -->|All counted| T["Show verified totals"]
  R -->|More remain| U["Continue counts after 100 while the list stays usable"]
  U -->|Coverage complete and versions agree| T
  U -->|Changed or incomplete| V["Withhold totals and restart counts on refresh"]
  U -->|Access denied| W["Clear rows, totals and open details"]
  P -->|Next| Q["Continue from the last displayed row"]
  P -->|While visible| Z["Recheck the displayed page without recounting"]
  L -->|Search or filter| S["Match originals across pages and apply the chosen filter"]
  H -->|Focus| H1["Find the selected action in the new page"]
  H1 -->|Still listed| H2["Show current details"]
  H1 -->|Missing| H3["Close old details and select the first available action"]
  H2 --> M["Inspect the selected original and its history"]
  H -->|Pulse| M
  J --> M
  P --> M
  S --> M
  M --> N["Original permissions and workflow rules govern every change"]
```

The Console checks the overview on entry and periodically while visible.
The service checks access on each request. It rechecks interrupted repository
confirmations even when the project version stays unchanged. A new version
invalidates open pages. A denial must clear protected results. Retry a failed
read without submitting the action again. Each screen can request its own
page without waiting for someone to open Focus.

**Focus behavior checked under controlled conditions on 20 December.** When the list refreshes, Focus keeps
the selected action’s ID and checks it against the new page. While the page
loads, an open **Source and evidence** dialog hides the earlier details.
If the action is still on the page, its current title and evidence appear
even if the row moved. On the same page, the list also restores its scroll
position and keyboard focus if the operator hasn’t moved to another control.
If the action left the page, the dialog closes and Focus
selects the first available action, or none if the page is empty.
A denied read clears protected results and closes the dialog. Renewing
access does not reopen it. For a temporary page failure, choose **Retry**
to read the same page with the current search and filters.

On restart the workflow service verifies its saved copy if private storage
is configured. Missing or damaged copies require a rebuild. An outside edit
that preserves both the count and the newest update can escape a quick check.
The service checks the whole list on the next read once the last full check
is an hour old. The register, original record and history remain separate.

**Focus and Pulse** display up to 100 actions per page. Search checks
titles, identifiers, sources and action labels across the complete summary.
Use **Next** and **Previous** for more matches. **Repository requests**
reads current originals for the page. Searching descriptions and notes still
uses the full Proposal register. **Lifecycle Transitions** combines current
handoffs with the loaded journal, counting the same route and receipt once.
The advisor receives counts and at most two examples from this overview.

**Proposal** opens the ordinary list separately. The status filter affects
visible rows. Cards count the selected search and source across statuses.
A retired Delivery link remains under **All states** or **Delivery retired**
and is excluded from **Total**. History still reads the selected source.
The derived summary can be rebuilt and cannot authorize an operation.

The first build or a full reconciliation may take longer than the browser
deadline. The service can finish an authorized build after that deadline.
Retry to read the completed result. Never treat a timeout as an empty list.

Repository Requests derives completion from the current canonical repository
gate as well as retained confirmation evidence. A resolved gate with a repository
reference does not become a new repository requirement merely because its old
confirmation receipt is absent. It remains inspectable under Resolved history,
with the source decision and missing-receipt distinction explicit. No receipt or
approval is fabricated. Opening a repository request lazily reads that original
Proposal and history before confirmation becomes available. Explicit original
references can be read independently of an incomplete collection; those selected
records do not masquerade as complete global coverage.

Runtime availability requires current exact composed Security acceptance and
Platform commissioning; source/UI proof alone does not activate the path.
Architecture authority remains `architecture-packet:delivery-1203-v1`. The
incubation choice reuses this boundary without a new credential, approval
authority or runtime service.

## Local Validation

### Completed Proposal inspection

A current completed source stays complete in the register, Hub, next action and
workflow navigation. Its recorded steps are read-only. Unfinished local drafts
cannot reopen it, and missing historical route or handoff details are shown as
not recorded rather than as new work. History remains available. A stale or
unavailable source still requires a source refresh before further decisions.

Existing `delivery_ref` links from earlier consumption are preserved even when
modern route/handoff receipts are absent. A bounded exact-ID metadata read supplies linked Delivery outcomes for the
native Proposal candidate page, without loading the global Delivery overview or
archived child trees. Done Delivery with an accepted Proposal is labelled as source
closeout pending; retired Delivery stays distinct from implementation. An
unavailable outcome does not erase the recorded link or invite duplicate routing.
The Proposal source status and version stay unchanged; source closeout remains
an independently governed owner operation.

Run:

```bash
python3 scripts/validate_repository.py
npm run check
npm audit --omit=dev
```

The integration can be exercised against the admitted `dev-integration` OOS
profile after Platform and Security supply runtime configuration. Do not use a
direct OpenProject endpoint as a substitute.

## Forms, submission feedback and original history

Both search boxes enforce their limits without a counter. The register
accepts 200 UTF-16 units and the repository picker accepts 128. Some
symbols count twice. Send the original register term on
every page and count request. Its lowercase match can be longer.

Triage summary, Decision notes, Route rationale and Handoff notes accept
2,000 Unicode characters after surrounding whitespace is removed. Check
the count below each of these fields. New text stops at the limit. Only
the part of a paste that fits is inserted. A restored draft stays intact.
Remove any excess before submitting. Both submission actions stay disabled
until valid. Advisor draft limits match that same contract.
Handoff readiness describes
an unsubmitted draft until an actual owner receipt is recorded. Live and local
preview processing labels differ, and the implementation repository shows its
actual reference rather than its responsible component.

Submitting an ordinary workflow command opens a shared pending dialog, blocks
repeat clicks/closing while in flight, and gives a readable result or error.
The draft survives an unconfirmed response. Existing deterministic command IDs,
source-version conflicts and approval/target gates remain authoritative.

Scroll to the end of the proposal timeline for the next page. Use **Retry**
if the read fails. **Continue history** is available when the next page cannot
be reached by scrolling. It includes repository confirmations, implementation reconciliation
and target failures with original dates, actors and receipt references. New
disposition events retain their accepted decision payload. Legacy events use
their original summary; current notes or route never substitute for an older
record. Creation is shown only when the source supplied its actual date. A
changed source version or conflicting original event stops page combination.
Technical references stay available through the shared disclosure pattern.

The preview browser suite uses isolated synthetic API responses for delayed,
failed, denied and interrupted paths. It does not create real Proposals or assert
live activation. Operator preview review precedes publication; exact composed
runtime acceptance and authenticated live readback remain the publication gate.

The accumulated preview register batch is documented in [Register navigation and coverage](register-navigation-and-coverage.md).

## Repository selection meaning

For Delivery, Disposition and Handoff identify one **main implementation
repository** for the initiative. Delivery planning records each work item's
implementation repository; another onboarded repository can be selected for a
particular item. This is not a promise that every child is assigned automatically.

For Prototype, the choice is the **incubation source home**. **Prototype Studio**
uses Studio's existing repository without requesting a dedicated project
repository. **Existing Repo** selects another incubation repository; **New Repo**
requires the existing Repository Control resolution before handoff. Landing is
still separate from capture, and the later Delivery handoff reviews the
implementation source home again.

These captions clarify existing scope. They do not change canonical payloads,
source custody, repository admission, historical decisions or command authority.

The shared repository choice reader reports loading until its first result or
error settles. An empty initial state is not evidence that Studio is missing.
Existing background refreshes keep their current behavior and submission still
requires current admitted repository evidence.
