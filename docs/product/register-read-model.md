# Console read strategies and walkthrough checks

## Understand the first screen

Load the selected page and request only the counts needed by this view.
Keep search, filters, page size, ordering and continuation consistent. A
summary can count more than the visible page. Explain exclusions. Never
substitute zero for a failed or partial count. Keep selected details tied
to their record. Load original evidence on inspection. Neither a count nor
a cached summary authorizes a transition.

Use a filtered query when the source already knows the fields and can
count and page them. Prefer a rebuildable summary when verification needs
expensive cross-record evidence each time. Check the actual costs at entry,
first populated page, next page, search, selection and refresh independently.

## Compare the existing consumers

- Proposal keeps retired records searchable outside Total. The unfiltered
  opening counts up to 100 source records and returns the selected page
  from the same read. Remaining counts and subsequent pages advance
  independently. Refresh visible rows without recounting the backlog. The full source remains available for exact inspection
  and search. An unknown Delivery outcome cannot reopen a completed step.
  A linked repository still awaiting confirmation uses the existing request.
  The Hub keeps its current action, History panel and footer. Counting and
  sparse searches may still scan the full backlog. The separate
  [shared overview](proposal-live-integration.md#repository-requests-and-whole-console-reads)
  serves counts and requested pages to other screens. Verify the current
  source and journal before reuse. Only open the selected record for detail.
- Repository Control counts by search and account across all matching pages.
  The selected status and page affect the rows only. Exclude other accounts
  using the verified provider identity before reading registration evidence.
  Search includes derived status and next action. Resolve those before matching.
  Never calculate overall counts from the visible rows.
  The repository service returns the fields needed for verified list rows.
  It reads the original bytes again before reusing any fields in memory.
  Check registration separately for each new search. Exact totals and a search
  with no matches can still require all source pages.
  See [the repository read diagram](repository-onboarding.md#how-the-register-checks-a-page).
- Model Operations reads one verified journal revision for operation history.
  The browser requests one page on opening and the original by ID on selection.
  A direct recovery request needs no list. Match action, target, provider
  identifier and reference across the authorized set. A change invalidates its
  cursor. Denial clears the affected record even when its dialog is already open.
  The separate profile request register reuses ordered summaries and reads the
  original source for review. See the [operation diagram](model-operations-live-integration.md#reading-permissions-routes-and-operations).
- Delivery Intake uses a service-owned register. Search and workspace narrow
  both recorded and unverified counts. The card and dropdown choose status.
  Do not open package history to populate a page. Inspect one receipt and
  verify its binding against its original source.
- Delivery Home counts actions. It can have several actions per Epic. Its
  verified activity page and the full Intake archive have different scopes.
  A PI or Epic link must preserve its selected target and return destination.
  Review the aggregate again after the other workflow decisions are settled.

## Handle interruption

When a register read fails without usable rows, center the reason and one
recovery action in the register body. Hide pagination until there are rows
to page or a successful read confirms the result. Keep the selection and
retry the failed position. Only an invalid position warrants starting over
on the first page. During a temporary outage, authorized rows for the same
selection may stay visible with the recovery action and warning in the footer.
Treat a 401 or 403 as a loss of access. Clear affected rows and details,
discard late responses and offer **Check access again** in the register.
Keep request references under Technical details.
Retry the failed read without replaying a write. In the comparison harness,
responses are examples and writes are blocked. Confirm live compatibility
separately before any release.

## Read patterns by workload

Choose the read from the question the operator is asking. A page size controls
what is displayed. Check how much work the source does to produce that page.

| Source and question | Read pattern | What must stay current |
| --- | --- | --- |
| Ordered database history, such as Governance Activity | Use a stable time and identity cursor, matching indexes and a bounded merge. Fetch one extra key to detect more results. | Preserve denied and failed events in the focused view. Keep each source’s continuation and coverage distinct. |
| File-backed registers and journals | Reuse a sorted selection under a source revision. Check membership and changed records. Recheck the revision after a multi-step read where the owner supports it. | A change during paging invalidates the selection. Retry from a known position. Keep details tied to the selected item. |
| Results derived from other services | Revalidate scope and membership. Reuse verified projections for a limited period or by immutable result identity. Put bounds on concurrency and retained data. | Refresh running work. Distinguish a partial search, an unavailable source and a verified empty result. |
| Current readiness and status | Share equivalent work, avoid overlapping polls and suspend background reads while hidden. | Recheck on return. A saved observation cannot authorize an operation. |

Keep selection, caller, scope and revision together. Share a pending read only
when those inputs permit the same answer. A version hint can avoid transferring
unchanged pages. It cannot replace an access check. Clear affected content and
cancel or ignore outstanding detail reads on loss of access. A temporary failure
may retain an explicitly stale result for the same authorized selection.

For a change to a reader, check the first open, repeat, concurrent requests,
a change between pages, a sparse or empty search, loss of access and recovery.
Measure source requests, records examined and retained data as well as elapsed
time. Check the work needed to reach a later page with representative data.
Keep preview measurements separate from deployed measurements.

## Walkthrough checklist

Apply these checks to each surface and its nested views. Record dated results
and untested paths in the [walkthrough inventory](walkthrough-inventory.md).
Measure first use separately from repeat reads.

1. Follow one real operator task from entry through selection, detail, action,
   result and return. Include dialogs, handoffs, history, recovery and any
   advisor that reads the selection. Identify what the operator needs first,
   what can arrive independently and what should wait for an explicit request.
2. Trace the page, counts, search, detail and refresh to their sources.
   Record the authority, fields used for matching, scope of each count,
   ordering, cursor, cache key, retention bound and invalidation signal.
   Check what work still runs when a dialog opens or a tab becomes hidden.
   Before choosing a design, compare each distinct read with the closest
   completed walkthrough for the same task. Check that the relevant part
   passed and still applies at the revision you inspected. One comparison
   can cover several screens that use the same read.
   - Under **Data loading**, cite the reference, date and revision. State
     what can be reused. Explain each material difference with evidence
     about the source, permissions, freshness, search coverage or cost.
     If there is no suitable precedent, say why and use the current
     behavior as the baseline.
   - Keep an unexplained difference open for the next check. Reopen an
     earlier pass only when evidence identifies a problem there.
3. Choose the least expensive correct query for each read. Push exact filters
   into the owner when the owner knows their meaning. Filter immutable fields
   before expensive joins. Keep derived fields and full original text searchable.
   Use local filtering only on a complete bounded collection or explicitly
   continue scanning. Use a rebuildable projection when evidence would otherwise
   be read repeatedly and there is a reliable way to detect changes.
4. Exercise first use after restart, repeat, simultaneous opens, later pages,
   common, rare and absent searches, tied times, and a change during paging.
   Compare all returned identities, ordering, counts and continuation against
   known complete results. Verify that a late match remains reachable.
5. Try incomplete, malformed, unavailable and denied sources, lost access
   during a read and successful recovery. Check the distinction between
   loading, zero matches, more to inspect, incomplete coverage and failure.
   Retry the read without repeating the operation.
6. Compare at small and growing volumes. Time the first useful rows and
   the complete counts or search from the same click. Include any delay
   before requests start. Check again on reopening. Include requests at
   each layer, records examined, payload size, peak simultaneous work and
   retained data. Record test conditions and any missing measurements.
   Set a repeatable expectation for that workload before extending the pattern.
   Recheck with representative data and contention before making live claims.
   Include overlapping reads and a cold rebuild when derived data is stored.
   Test missing or damaged summaries and an update during recovery.
   Under **Performance**, compare alternatives on the same task, data,
   access, cache state and measurement boundaries. Verify equivalent results
   first. When those conditions differ, state the limits and avoid ranking
   the designs by their timings.
7. Apply the [walkthrough diagram check](walkthrough-inventory.md#during-every-walkthrough)
   to significant reads. Trace a first opening, a change and a failed read on
   the same diagram. Check the shared result against each screen that uses
   it. Identify which details still require the original record.

### Refresh and connected screens

List every affected consumer before changing a shared read. Include summary
cards, filtered lists, dialogs, links into other workflows and advisor context.
For each, compare counts with the same source, scope and permissions. A
partial result must keep its limitations when another screen consumes it.

On an unchanged refresh preserve the valid selection by identity, query,
position, scroll and keyboard focus. Ignore late results from an earlier
selection or revision. If the item disappears, clear its details and explain
the fallback. Verify that a background update cannot move a user who has
already navigated away. Recheck access before revealing protected details.
Exercise failure and retry on a later page and with a dialog already open.

## Measured operating expectations

These examples are regression checks for specific inputs in a controlled
preview. Their request counts are reproducible. They do not set a common
response-time requirement for unrelated views.

| Workload | Expectation and limit |
| --- | --- |
| Database activity | For a recent list of eight, seek by time and stable identity with one lookahead per ordered stream. Inspect the query plan for both focused and all events. Include a denial and a late event. A free-text filter may need more windows. |
| Workflow activity | With 500 distinctly dated completed runs in descending order and three events per run, the first 25 events need five membership pages and nine results. An unchanged repeat still checks membership and can reuse all nine results. Ties or missing times may require all 500. Never assume visibility order. |
| Activity search | History makes up to four rounds per request. Each service returns at most 100 candidates per round. Workflow activity can examine 400 events per round for a necessary search term. Database history retains its 100-row seek. Preserve continuation whenever more data remains. Check the oldest match, missing term, common term and display-only wording separately. |
| Delivery Intake | With 1,000 records, ten overlapping opens by the same caller share a single build of 20 source pages. Later pages at sizes 25, 50 and 100 reuse it while valid. Verify a changed record and recheck access. |
| Proposal | Keep the native page position when excluding an ingress. For 251 items with 51 matching the selected source, verify all 51 including the last match. Only matching items need linked evidence. Count windows cover up to 100 items. For an unfiltered opening, verify one source list read up to 100 and independent row and count positions beyond 100. Include 25, 50 and 100 rows, space-only searches and access loss during counts. |
| Repository Control | For 1,000 unfiltered records at 25 rows per page, the opening reads one source page. Ten count requests inspect the remaining 39. Moving to page two should read one more source page and keep the original count in progress. Check an early **Next** with no further matches, access loss, revision changes and the last match at 25, 50 and 100 rows. Measure rare and missing searches separately. With a valid private lookup, restart checks file metadata and reads 25 originals for the first page. A missing or damaged lookup requires full verification. |
| Model operation history | Routing alone requests no operation list. Check 105 authorized operations and one other caller at 25, 50 and 100 rows. One verified load covers the unchanged journal, including a selected original. Concurrent replacement must invalidate the old position. Verify corruption, direct lookup without a page, access loss with detail open and a delayed original reply after denial. |
| Status or journal | Verify that observation stays fresh on return. An unchanged journal may reuse its ordered selection. Measure first build and changed revision separately. A bounded prefix cannot establish a complete history. |

A slow cold read calls for a source trace first. Check the query plan, evidence
fan-out and bytes transferred before adding storage. If a current source cannot
answer a search exactly, keep continuation and report the remaining cost.
