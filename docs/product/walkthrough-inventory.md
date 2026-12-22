# Console walkthrough inventory

**Inventory updated 22 December 2026 · Next review — [Model Operations](#model-operations)**

On 22 December the [Model Operations](#model-operations) updates went live. The installed test used a temporary permission profile, changed providers and restored the original settings. The local model rejected a short message. The Console also reported connection errors while work continued, and could not verify a profile it was already using. These observations are from Console #234, before the follow-up release.

On 21 December the installed Console passed the [Proposal](#proposal) waiting checks and the [Repository Control](#repository-control) walkthrough for the local operator. The GitHub check used one authorized test repository. The [future release inventory](#future-release-inventory) keeps installation, unattended startup and broader account testing separate.

## Review status

Dates in these tables are from **2026**. Each cell dates the evidence behind its current status. This can be the date of the release or report if the exact test time is unknown. Pending means no qualifying evidence yet. Updating the inventory does not renew an earlier pass. Select a surface for the evidence, limits and next check. Delivery has seven [separate reviews](#delivery-areas). A release can contain a repair while the rest of the surface still awaits review.

| Surface | Design | Usability | Workflow | Accuracy | Data loading | Performance | Recovery | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [Primary Console](#primary-console) | Passed · 06 Dec | Passed · 06 Dec | Partial · 19 Dec | Open · 20 Dec | Open · 20 Dec | Open · 20 Dec | Preview · 20 Dec | Partial · 19 Dec |
| [Proposal](#proposal) | Passed · 21 Dec | Passed · 21 Dec | Passed · 20 Dec | Passed · 20 Dec | Passed · 20 Dec | Passed · 20 Dec | Passed · 20 Dec | Passed · 20 Dec |
| [Repository Control](#repository-control) | Passed · 21 Dec | Passed · 21 Dec | Passed · 21 Dec | Passed · 21 Dec | Passed · 21 Dec | Passed · 21 Dec | Passed · 21 Dec | Passed · 21 Dec |
| [Model Operations](#model-operations) | Passed · 22 Dec | Passed · 22 Dec | Open · 22 Dec | Reopened · 22 Dec | Passed · 22 Dec | Passed · 22 Dec | Reopened · 22 Dec | Open · 22 Dec |
| [Delivery](#delivery) | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Open · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Open · 19 Dec | Partial · 19 Dec |
| [Prototype Studio](#prototype-studio) | Pending | Pending | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec |
| [Product Portfolio](#product-portfolio) | Pending | Pending | Partial · 19 Dec | Open · 19 Dec | Open · 19 Dec | Partial · 19 Dec | Open · 19 Dec | Partial · 19 Dec |
| [Orchestration](#orchestration) | Pending | Pending | Partial · 19 Dec | Open · 19 Dec | Open · 19 Dec | Partial · 19 Dec | Open · 19 Dec | Partial · 19 Dec |
| [Lifecycle Transitions](#lifecycle-transitions) | Pending | Pending | Partial · 19 Dec | Open · 20 Dec | Open · 20 Dec | Partial · 19 Dec | Preview · 20 Dec | Partial · 19 Dec |
| [Workspace Registry](#workspace-registry) | Pending | Pending | Partial · 19 Dec | Partial · 19 Dec | Open · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec |
| [Dev Integration](#dev-integration) | Pending | Pending | Partial · 19 Dec | Preview · 19 Dec | Preview · 19 Dec | Partial · 19 Dec | Preview · 19 Dec | Preview · 19 Dec |
| [Governed Releases](#governed-releases) | Pending | Pending | Partial · 19 Dec | Preview · 19 Dec | Preview · 19 Dec | Partial · 19 Dec | Preview · 19 Dec | Preview · 19 Dec |

## Delivery areas

| Surface | Design | Usability | Workflow | Accuracy | Data loading | Performance | Recovery | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [Home](#home) | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec |
| [Intake](#intake) | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec |
| [Work Design](#work-design) | Pending | Open · 19 Dec | Partial · 19 Dec | Preview · 19 Dec | Preview · 19 Dec | Partial · 19 Dec | Open · 19 Dec | Preview · 19 Dec |
| [Refinement](#refinement) | Pending | Pending | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Pending | Partial · 19 Dec | Partial · 19 Dec |
| [PI Planning](#pi-planning) | Pending | Pending | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Pending | Partial · 19 Dec |
| [Execution](#execution) | Pending | Pending | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec |
| [Catalog](#catalog) | Pending | Pending | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Pending | Partial · 19 Dec |

## Nested and shared views

Review shared behavior once and check each use in context. Add a row when a nested view needs its own decision or can regress independently.

| Surface | Design | Usability | Workflow | Accuracy | Data loading | Performance | Recovery | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [System Health](#system-health) | Passed · 10 Dec | Passed · 10 Dec | Partial · 10 Dec | Partial · 10 Dec | Partial · 10 Dec | Pending | Partial · 10 Dec | Partial · 10 Dec |
| [Governance Activity](#governance-activity) | Passed · 18 Dec | Passed · 18 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec |
| [AI Activity and advisors](#ai-activity-and-advisors) | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Partial · 19 Dec |
| [Source editor and import](#source-editor-and-import) | Pending | Pending | Partial · 30 Nov | Pending | Pending | Pending | Partial · 30 Nov | Partial · 30 Nov |
| [Shared interface patterns](#shared-interface-patterns) | Passed · 18 Dec | Partial · 18 Dec | Partial · 18 Dec | Partial · 18 Dec | Partial · 18 Dec | Pending | Partial · 18 Dec | Partial · 18 Dec |

## Reading the inventory

- **Passed** — the named check passed for the scope and revision recorded below. Preserve the decision until affected by new evidence.
- **Partial** — evidence covers only some paths or conditions. The remaining check is identified below.
- **Pending** — the current walkthrough has no qualifying result yet. An earlier implementation can exist.
- **Open** — a specific issue has evidence and still needs correction or a decision.
- **Reopened** — new evidence affects a previously accepted check. Keep the original approval and narrow the follow-up to what changed.
- **Preview** — the stated repair passed in isolation. Check the corresponding entry for the scope of operator review. Verification on the installed revision remains outstanding.

An unresolved finding determines the status of the affected check. An unresolved issue takes precedence over another repair in preview. Keep separate notes for both. Keep the relevant parent check incomplete while a child issue remains open. Record a genuinely inapplicable check as **N/A** with the reason. Do not average these states into a readiness percentage.

## During every walkthrough

1. **Before starting**, read the row and evidence, check the current revision and name the task, entry point, selected record and primary question. Check outstanding issues before repeating a passed exercise.
   - Before choosing how to load data, use the [read checklist](register-read-model.md#walkthrough-checklist) to compare the closest completed walkthrough for the same task. Record the decision under **Data loading** and the measurements under **Performance**. One comparison can cover screens that share the same read.
2. **At every screen you actually visit**, look across the other columns too. Use 2560 × 1440 at 100% for this review. Capture before and after examples for visual changes. Check the loaded and intermediate state, panel hierarchy, spacing, text, actions, counts, focus, feedback and return path. Keep track of tabs, dialogs, advisors and states you did not reach.
3. **When something looks wrong**, reproduce it. Compare the current contract, the last accepted example and other users of the same component. Distinguish a deliberate exception, a stale test, a missing prerequisite and a product defect. Keep an unconfirmed observation as a question with the next test.
4. **Reopen only the affected check.** Record the date, surface, exact view, observed and expected result, revision and evidence. Preserve previous passes and list other affected callers. Address a confirmed regression before depending on the affected behavior. Discuss a change to an approved pattern before implementing it.
5. **After repair**, repeat the failing case and the adjacent states. Update the row and append the result, including the test, operator decision, release reference and what was actually verified live. Carry remaining limits forward. An isolated pass can move a fix to Preview. Record publication and live verification separately. When a walkthrough reaches review, include one dated result and a reason for each of the eight checks in its evidence. Use the same wording and order as the row. Preserve the scope of earlier approvals.
6. **Before marking a significant workflow complete**, verify its diagram against the revision you tested. This applies when a task crosses screens or services, shares or stores data, or depends on an approval, handoff or recovery path.
   - Reuse a diagram that matches the flow. Correct it if the behavior changed. If none covers the flow, add one to the relevant product guide. Link the same diagram from the affected views. A button or dialog within a covered flow needs no separate diagram.
   - Show where the task starts, which systems it depends on, who holds the original record, what each screen receives and how updates reach it. Show applicable decisions, failures, access loss and how to recover safely. Follow the [architecture change rule](architecture/README.md#change-rule) for changes to the system model.
   - Under **Verification**, record the diagram link, date checked, revision, implementation status and paths actually verified. Distinguish a planned design, a tested preview and verified installed behavior. Leave the affected check open if coverage is missing or inaccurate. Keep earlier approvals and dates when applying this rule on the next visit.
7. **Check every affected screen.** Follow a changed read or control through its other callers, including secondary dialogs and background refresh. Repeat the failing case, its successful alternative, keyboard use and access loss where relevant. Fix regressions introduced by the change. Record unrelated issues against their own surface. Add the smallest meaningful automated regression checks and confirm the routine test command actually discovers and runs them.
8. **Update the [future release inventory](#future-release-inventory)** in this surface's evidence before finalizing. Include what ships, what is optional or excluded, and the evidence still needed. Carry an unresolved item forward with its next check. Update the existing entry when revisiting a surface.
9. **Before moving on**, refresh this inventory and the review copy from the same revision. Read back the eight states, evidence dates and remaining actions in the source, on screen and in the exported list. Resolve mismatches before reporting completion. Keep private evidence outside the repository. Reconcile additions or renamed surfaces with the [operator map](architecture/views/02-operator-surfaces.md) and current navigation.

For example, if Proposal search exposes an old metadata card in the Hub, first verify the rule for that panel. If confirmed, reopen **Proposal → Design → Hub metadata**, check other callers, then compare the repaired state with the approved pattern. The already accepted capture form keeps its pass. This is a hypothetical example.

## Future release inventory

**20 December 2026 · In progress.** Use the surface rows above as the index.
Add one dated **Release scope** entry under each surface as it is reviewed.
A missing entry means unassessed. Prior design approvals still stand.
Reference shared dependencies once and link back from their other consumers.
For each workflow record the following in its existing evidence.

- **Included, optional, excluded or undecided.** Name the user outcome, routes,
  dependencies and responsible component. Identify setup, permissions,
  software and contract versions, and any development-only substitute.
- **Data and recovery.** Identify authoritative records, private data,
  credentials, rebuildable data, retention, backup and restore requirements.
- **Proof.** Link the verified workflow and its diagram. Record the build,
  environment, what worked, what was simulated and the next unresolved check.

At release review, reconcile these entries against the navigation, underlying
services, packaged files, licenses and dependency manifest. Include background
jobs, migrations and services without a screen. Resolve every omission or
undecided item. The existing product packaging review owns qualification of
the exact release. These installation checks remain open.

| Release check | Evidence needed |
| --- | --- |
| Independent setup | Prove a clean installation with private empty state, bundled contracts and no developer checkout, test fixtures, local secrets or historical projects. Start with one Windows/WSL operator. Decide runtime dependencies and resource limits from measurements. |
| Optional connections | Test personal, organization and combined GitHub setup, access to future repositories, revocation and private access. Verify startup without AI, later provider setup and clear experimental status. |
| Security and operations | Verify account isolation, private storage, permissions, secret renewal, diagnostics, retention, startup under contention, upgrades, rollback and restore onto another installation. |
| End-to-end use | Run the advertised direct and Prototype routes through Delivery to a working product with fresh accounts. Verify degraded operation, restart, a reused browser and recovery without developer intervention. |

## What to check

| Check | Evidence to collect for the named task |
| --- | --- |
| Design | Compare the primary layout, modal width and height, hierarchy, panel order, metadata, buttons, clipping, scroll and keyboard focus with the [design profile](design-profile.md) and [Teras rules](teras-contract.md). Delay each request and verify [loading placement](loading-feedback.md), visible motion, reduced motion and stable dimensions. |
| Usability | Walk the task without external instructions. Check terms, defaults, automatically available values, next action, outcome and return. For every text input and text area inspect [limits and counters](teras-contract.md#field-rules), including later steps, restored drafts and pasted text. For content entered for a record, check the small count below the field, used and maximum characters and remaining space in parentheses. Searches, filters and temporary lookups must enforce their limits without a counter or extra helper space. Check the exact boundary, edits and submission rules in both cases. Match progress to the actual step, including retries and checks of earlier submissions. Verify focus, one announcement per task and a clear outcome. |
| Workflow | Follow the original item through every applicable entry, nested step, advisor, decision, handoff, history and return. Verify that a user can finish the job and that restricted actions stay restricted. |
| Accuracy | Compare status, totals, search, membership, ordering, scope, timestamps and access with the original source. Distinguish unknown, partial and verified zero. |
| Data loading | Use the [read checklist](register-read-model.md#walkthrough-checklist). Compare the closest completed walkthrough for the same task. Cite the date and revision, explain what you reused and justify differences. If none applies, explain why. Trace each field, duplicate requests, hidden work, cache refresh and updates across open views. |
| Performance | Check that results agree. Compare the same task, data, permissions, cache state and timing boundaries before and after. State any limits on comparison. Time the first usable rows and complete visible totals from the same click. Repeat on reopening. Record transferred bytes, source reads and any duplicate first page. Measure detail and search separately. Measure first use, repeat, growth and competing requests. Record workload, target, timings, request counts, work and memory where relevant. |
| Recovery | Try slow or missing data, malformed results, permission loss, late replies, interruption, retry and reopening. Recover the original outcome before repeating a submission. |
| Verification | Record the revision, date, tested paths, results, user review, release and live observations. For significant workflows, apply the [diagram check](#during-every-walkthrough) and link the verified flow with its date, status and remaining gaps. A read-only visit cannot prove a write. |

For **Orchestration, Lifecycle Transitions, Workspace Registry, Dev Integration and Governed Releases**, start at the primary screen. Compare the existing full desktop layout with the large, narrower layout used by Proposal, Repository Control and Model Operations. Use identical content and desktop settings. Check populated, sparse, loading, denied and failed states. Size dashboards, forms and history independently. Record the reason for keeping or changing each layout. No resizing decision has been made.

## Evidence and next checks

The first walkthrough focused on design and task usability. The subsequent read review checks accuracy, cost and recovery, while keeping all visited screens under observation. Dates and revisions are in the [evidence log](#evidence-log). Unless otherwise stated, current observations below refer to the **19 December inspection of the 18 December build**. A test link identifies the scenario to repeat. It does not establish that every test in the file passed.

### Primary Console

**Reviewed.** [Primary and shared controls](https://github.com/mfshaf7/governance-operations-console/pull/214) covered Pulse, Command Center, Focus, resource details, activity, account and agent interactions. [Attention changes](https://github.com/mfshaf7/governance-operations-console/pull/222) separated action entries from totals. System Health has its own row. Account setup remains a separate decision. Settings was reserved in the historical review.

**20 December 2026 · Proposal coverage.** In the local preview, Pulse and Focus use one set of counts. Both reached page two in the 10,000-decision check. Focus found a late title in one request after loading. Other sources were deliberately unavailable. A temporary failure offered Retry. Access denial cleared the list and search results. Confirm mixed sources and access on the installed build. See the [shared Proposal diagram](#proposal) for Pulse and Focus.

**Focus · 20 December 2026 · Preview.** Before repair an automatic refresh selected row one instead of row six. Access loss left the earlier title in an open dialog. In the [Proposal recheck](#proposal), the sixth row stayed selected and visible through the normal timer and a denied read closed Source and evidence. Separate checks covered a moved, edited or removed item and retrying a filtered page. Other Primary Console recovery paths still need review.

**Recovery · 20 December 2026 · Preview.** The new Proposal pages in Focus and Pulse now use the shared read error layout. The page label is readable in both. Retry restored page two and kept keyboard focus inside the affected panel. The failed priority list no longer asks for a selection. The earlier empty selection prompt still needs a wording review during the Primary Console walkthrough.

**Next.** The browser started 29 requests on entry in one observation. Concurrent starts alone do not establish contention. Compare a fresh start, repeat entry, a hidden tab and return. Reconcile each Pulse category with Focus and the selected action. Check account access, sessions, unsent text and both agent positions against [Primary maintenance](primary-console-maintenance.md).

### Proposal

**Installed check · 21 December 2026 · Waiting feedback.** [Console #230](https://github.com/mfshaf7/governance-operations-console/pull/230) shipped the accepted changes with Repository Control. At 2560 × 1440 the register showed 45 visible and three retired proposals. A delayed read kept the first page in place, disabled Next and animated the footer. The next page started at 26. A browser-only interruption showed distinct animated save and outcome checks. Reduced motion stopped the animation. The draft survived. The browser intercepted both the submission and the lookup. No new proposal was recorded. The installed Hub, history and request list opened. The delayed totals and handoff examples below used controlled replies. All other 20 December results retain their original scope.

**Preview review · 21 December 2026.** The operator accepted the changes after inspection found text-only waits and an interrupted save that appeared to submit again.

- **Design.** Held responses at 2560 × 1440. Each affected wait showed one running indicator in the footer, summary, handoff panel or save button. Retained page one while page two loaded. With reduced motion the bars stayed visible and static. Checked the eight-second reminder on opening.
- **Usability.** The capture test held the save and the check separately. It observed one submission and one outcome read, disabled actions, different task labels and the preserved draft on failure. The placement review includes examples 3, 4, 8 and 11. No external write was made.

**Installed check · 20 December 2026 · 11:50 MYT.** The [published update](https://github.com/mfshaf7/governance-operations-console/pull/228) was verified on Console `e41312b`, workflow service `3c2a580` (#466) and security review `9e63298` (#545). These identify the software tested before this evidence was published.

**Walkthrough results · 20 December 2026.** Completed for one local operator at 2560 × 1440. The ordinary browser run used reads only and recorded no browser or API errors. It included Pulse, Focus, governance activity, capture and the paths below. Tests of submissions and failures used controlled conditions.

| Check | Dated result | Evidence and remaining work |
| --- | --- | --- |
| Design | Passed · 21 Dec | See the installed waiting checks above. Earlier result on 20 Dec. The operator accepted the Hub, capture, workflow fields, connected views and both revised searches. Checked the installed desktop at 2560 × 1440. Both searches keep their space without a counter. |
| Usability | Passed · 21 Dec | See the installed waiting checks above. Earlier result on 20 Dec. The title and context show counts below the fields. The four workflow fields warn about oversized drafts. Search stops at 200 in the register and 128 in the repository picker. Neither search shows a countdown. The picker check used controlled data on the installed interface. |
| Workflow | Passed · 20 Dec | Controlled browser and service checks covered accept, park, reject, repository choices, Studio, direct Delivery, recovery and duplicate prevention. Installed reads covered repository requests, the Delivery list, closed History and return to Hub. No new live handoff was created. |
| Accuracy | Passed · 20 Dec | Two complete reads agreed on the order of 48 distinct proposals. Three retired explain the displayed 45. The installed service accepted valid 200-unit searches including a lowercase expansion and rejected 201. Clearing to spaces restored the first page. |
| Data loading | Passed · 20 Dec | Each of five openings on the installation used one register request. Paging at 25, 50 and 100 matched the source. Unchanged pages sent no rows. Controlled checks covered counting after 100 records and navigation from the last visible row. |
| Performance | Passed · 20 Dec | Five openings per installed version, measured from the same click. Median time to rows changed from 1,028 to 1,286 ms and to verified totals from 2,045 to 1,286 ms. See the separate 10,000-record comparison below. |
| Recovery | Passed · 20 Dec | A denial simulated in the browser cleared the protected list and title. Retry read the original from the installed service. Controlled checks covered damaged summaries, concurrent changes, late responses, interrupted capture and lost access. |
| Verification | Passed · 20 Dec | Checked the shared read diagram below against the installed revisions on 20 December. Verified the active versions, scheduled checks, private search index, both backup copies and the live browser paths. The release scope below distinguishes the remaining qualification work. |

**Release scope · 20 December 2026 · Local installation verified for reads.**
Include capture, triage, review, search, history and handoff. The Console
uses the authenticated workflow service and Workspace Proposals in OpenProject.
Repository linking, Prototype and Delivery depend on the chosen route.
Retain authoritative proposals, decisions, handoff receipts and the private
journal. Rebuild derived summaries from their sources. Exclude preview records
and developer credentials. The optional advisor needs a configured provider.
The installation confirmed the private index and both backup copies. Backup
verification does not prove restoration. Qualify first use, actual account
changes, representative concurrent load, restore and both handoff routes
on a clean installation. The diagram linked below covers the
shared read used by the Primary Console, Lifecycle and repository requests.

**Shared read diagram · 20 December 2026.** [How the Console reads proposals](proposal-live-integration.md#repository-requests-and-whole-console-reads) matches the installed opening, shared summary, original, history, repository requests and handoff lists. Tests of advisor inputs, edit detection, large counts, failure handling and restart used controlled conditions.

**Register opening · 20 December 2026.** On the previous installation (Console #227 and service #465), the register waited for the first page or 1.5 seconds before asking for counts over the same records. On #228, each opening returned 25 rows and complete counts for all 48 records together. Median time to both fell from 2,045 ms to 1,286 ms. Both measurements start at the click and include rendering. These are five openings each on one desktop, with no guarantee for larger installations.

**First rows and complete counts.** The first 25 rows took 258 ms longer by median. In eight more pairs of requests on the same installed build, alternating their order, the page alone took 542 ms and the page with counts took 764 ms by median. Both returned the same first 25 IDs. Counting the rest of the first 100 can delay the rows. It also removed a second request and the wait before it. These request timings exclude rendering.

**Paired desktop check · 20 December 2026.** Both local builds used the same workflow service and simulated records at 2560 × 1440. The earlier build used separate requests. The new build asks once for rows and the first counts. With 48 proposals, including three retired, and 300 ms added per source list request, all six openings showed 25 rows and a total of 45 together. Response bodies grew from 27,245 to 27,274 bytes. The main gain was removing the second wait. The first comparison showed rows after 593 and 591 ms. After the space-only search repair the repeat showed rows after 601 and 582 ms. The complete screen took 855 and 582 ms in that repeat.

With 10,000 simulated proposals and no added delay, eight openings per version gave median times of 188 and 157 ms to first rows and 1,636 and 1,511 ms to complete totals. The number of source list reads fell from 101 to 100. Both used two version checks. Response bodies grew from 62,569 to 72,897 bytes because the count pages now carry a change check. These measurements do not predict installed timings. A large backlog still needs a full count.

**Boundaries and recovery.** Empty, 25, 48 and 101 records passed with all three page sizes. The 10,000-record run used 25. At 131 records we switched from 25 to 100 to 50 and back, checked the exact IDs after Next and Previous and confirmed a single continuation for totals. Clearing search to spaces originally failed with HTTP 400. Ordinary and nonbreaking spaces now request the unfiltered page. Search preserves spaces around a nonempty term. Unchanged first pages returned 204 with no response body. Tests rejected changes to Proposal or Delivery during counts even with unchanged record IDs and totals. Missing off-page evidence withheld the total. Denial cleared the selected original and list, and Retry restored them. The AI activity test now checks the completed record in read-only History and returns to the same activity page.

**Earlier installed comparison · Console #227 · 20 December 2026.** Repeated the earlier local desktop sequence with 48 source records. First 25 rows appeared in 1.214 s versus 2.076 s, reopening in 1.051 s versus 1.524 s. The separate totals request took 1.182 s versus 1.988 s after it began. An absent search used one response in 1.090 s versus two taking 1.948 s and 1.679 s in parallel. The original took 162 ms versus 176 ms and History took 202 ms versus 179 ms. These single observations are not a guarantee. Exclude the earlier expired session's rejected requests. Two overlapping reads returned all 48 records in order, including the last title when searched. The two summary responses took 448 ms and 433 ms.

**Work saved and remaining cost.** Four idle reads and two under Inspect previously sent 308,274 bytes of repeated list data. Over 62 seconds idle and 34 seconds inspecting, four list checks returned 204 and none ran under Inspect. Primary entry now reads a small summary and visible actions instead of two full overview pages. It can still make more requests. A controlled clock advanced past one hour. Two callers shared a single full check, recovering an edit missed by the unchanged timestamp and count. At 48 examples it read one page in 50 ms. At 10,000 it read 100 pages in 457 ms. These use simulated data without network cost. An external edit preserving both indicators can remain hidden until the first read after that interval. Inspect the original before acting.

**Evidence from the earlier reviews.** The following dated observations describe their own builds. The results above supersede earlier publication and recheck instructions.

**Reviewed.** The [first walkthrough](https://github.com/mfshaf7/governance-operations-console/pull/215) covered 38 review entries including capture, register, Hub, triage, disposition, handoff and advisor recovery. Preserve the Hub current action, separate History panel and footer. The 18 December installed check opened a closed Proposal, visited History and returned to the Hub.

| Specific check | Evidence date | Evidence and next action |
| --- | --- | --- |
| Interface and wording | 10 Dec 2026 | The 7–10 December approvals remain in effect after the 18 December release. Preserve the [approved task flow](domain-contracts/proposal.md). Recheck the screens touched by read changes. |
| Recorded facts | 20 Dec 2026 | The 10 December design check reopened for pill placement only. In Proposal Record, inspect PR-740. Each Evidence value should wrap beside its status, preserving the gap and the right edge. The local browser test failed before the repair and passed after it. The other layout decisions stand. |
| Handoff safety | 19 Dec 2026 | Before the repair the published build offered Start while a check was pending. The local preview verifies the proposal, version and packet. Missing, denied or mismatched responses keep Start locked. Retry reads status only. The workflow service rejects a second application ID under the same lock as the first write. |
| Search and paging | 20 Dec 2026 | Register search checks the complete triage and decision notes beyond the excerpt. Page and count results matched source records in controlled lists up to 10,000. A moved boundary requires a first-page refresh. The 19 December issue with multiple presses of Next was resolved in preview. See Search at scale below. |
| Totals and first use | 20 Dec 2026 | On 18 December the installed study reconciled 48 originals, including three retired outside Total. Across eight simulated openings per build the first rows appeared at a median 0.964 s instead of 1.356 s. Rows and totals together took 1.389 s instead of 1.356 s. Opening still reads the visible 25 and scans for totals independently. |
| Recovery and navigation | 19 Dec 2026 | Desktop checks cover [completed and interrupted handoffs](../../tests/browser/proposal-completion.spec.mjs), [Studio incubation](../../tests/browser/proposal-studio-incubation.spec.mjs), linked and new repository choices, direct Delivery, capture recovery, access loss and History. See the 20 December recheck for preview results and remaining issues. |
| Search at scale | 20 Dec 2026 | A last match and an empty search previously needed 16 presses of Next in 10,000 examples. The preview needed none. All 42 first-page and total comparisons agreed. One pass examined 10,000 rows instead of 20,000. A broad search starts with up to 100 source records. Measure separately before adopting this elsewhere. |
| Record and History | 20 Dec 2026 | Both routes originally failed when the source returned 101 or 500 visible events together. Both local routes now open. With 1,000 events, all were returned once using either source format. A new opening checks activity even when the record version is unchanged. Access loss and a changed version block continuation. Full reads still have a 20-provider-page limit. |
| Capture Proposal | 20 Dec 2026 | Local desktop preview. Small counters below both fields show usage and remaining space. The title stops at 120 and the description at 4,096. Checked typing, paste, replacement, deletion, Unicode, interrupted submissions and server limits. The comparison is in Proposal preview checks. |
| Workflow text areas | 20 Dec 2026 | Summary, Decision notes, Route rationale and Handoff notes now use the 2,000-character rule below the field in preview. Tested correction of an oversized draft and a delayed repository reply. |
| Search limits | 20 Dec 2026 | Before #228 the register let 201 units reach the service, which rejected them with 400. A valid term of 200 capital dotted I letters also returned 400 after lowercasing. The installed repair preserves the original query for counts and allows the longer response only. The register enforces 200 units and the repository picker 128. Both keep those limits out of the interface. |
| Focus priority search | 20 Dec 2026 | Preview. One request after opening for a late title among 10,000, with one access check and no repeat source rows. One visible page can include all three categories of Proposal action in a single page request, including when other work appears between them. Checked interrupted reads, access loss, literal matches, page boundaries and order. |
| Overview consumers | 20 Dec 2026 | Preview. All 6,667 actions matched their original links and evidence for 10,000 mixed proposals. Checked Pulse, advisor context, requests and handoffs. At 100,000 mixed proposals the old preview stopped at 2,700. The new summary counted all 100,000. Inspect, History and register totals still have separate reads. |
| Summary cost and recovery | 20 Dec 2026 | Preview with simulated records. At 100,000 the initial summary took 7.93 s and a repeat took 9 ms. Five simultaneous requests shared one build at 10,000. A new process reused the saved file after checking access. One edit read 100 rows with distinct times and 100,000 with tied times. An outside edit that preserves the total and newest update can escape the quick check until a full recheck. At 48 mixed proposals the median first summary and Focus page took 58.9 ms versus 11.6 ms before. See the installed comparison and controlled one-hour check above. |
| Repeat reads and access | 20 Dec 2026 | The installed check previously downloaded the same 25 IDs six times. In preview unchanged list checks returned no body. The list paused under Inspect. Reopening and writes make fresh reads. The installed session expired during the earlier check. See the restored access test above. |

**Desktop recheck · 20 December 2026 · Preview.** On this branch the 90-second refresh used to reset the selection and access loss left the title in Source and evidence. The first repair kept the selection but reset the list position. The revised build kept the sixth item selected, visible and focused at the same scroll position after 93 seconds with 301 simulated proposals. Focus checks the action ID against the current page, hides the previous details while checking, uses the current title after edits and closes the dialog if the action disappears. A denied summary or page clears protected results. Restoring access leaves the dialog closed. Pulse, Repo Control and Lifecycle Transitions also cleared the sample on denial. Screenshots compare both builds at 2560 × 1440.

**Test coverage.** The Proposal branch includes the corrected Retry and access checks. The Lifecycle tests date the sample and target the transitions table. All 61 Proposal and 12 related browser checks passed in preview at 2560 × 1440. After the final CSS spacing change, nine focused Proposal cases and all 12 related cases passed again. These include five refresh and access checks and both outcomes for interrupted captures that exceed the new limits. The earlier 13-case browser suite overlapped with these checks. The 104 service tests and 1,279 Console checks passed. A repeat comparison matched 6,667 actions and 3,333 handoffs from 10,000 simulated proposals. See the installed comparison above for the single-operator check.

**Original layout approval · 20 December 2026.** The operator accepted the normal Proposal design shown in preview. The subsequent desktop comparison found separate issues in [Focus and Pulse](#primary-console) and [Lifecycle handoffs](#lifecycle-transitions). The operator accepted all five before and after comparisons in Proposal preview checks under Connected views on 20 December. They cover only paths introduced in the Proposal batch. The Proposal branch includes the desktop regression cases in proposal-page-recovery.spec.mjs.

**Initial follow-up verification · 20 December 2026.** All 64 Proposal browser cases passed at 2560 × 1440, including a delayed repository check while editing. Two additional checks intercepted Park and Reject submissions and confirmed neither sent a handoff route. The Console passed 1,280 local checks, type checks, architecture checks and build. The service passed 105 focused tests. Both draft components together returned valid rows and counts for three boundary searches. The response-only adjustment permits the longer lowercase representation of a valid search. No change to who can read or submit.

**Closure · 20 December 2026.** The operator accepted examples 5 and 6. The follow-up passed 1,281 Console checks, 22 desktop browser checks and 2,244 service tests. The installed checks above supersede the earlier preview instructions. Reopen only an affected check if the behavior changes or new evidence appears.

### Repository Control

**Installed check · 21 December 2026 · 18:25 MYT.** The local single-operator Console ran [#230](https://github.com/mfshaf7/governance-operations-console/pull/230) at `e8431262` with workflow service `5d083705`, Control Fabric `6c5226a5`, Workspace Governance `2fc365da`, Platform `a070ce8d` and Security `7a36e11c`. The supervisor reported current data and scheduled credential renewal succeeded. Both recovery copies included nine independent volumes and an inventory of eleven databases. The checks below apply to this release.

- **GitHub.** A dedicated grant covered one private test repository. The server reported no recorded conflicts. The operator-approved archive and immediate unarchive both succeeded through the installed Console. Readback showed archived, then active. A separate GitHub check confirmed the same private repository was active. Reopening Repository History showed both events. The restore receipt refers to the archive receipt. The independent check revoked its temporary token.
- **Startup limit.** First activation disagreed about whether history was enabled before its journal existed. Platform #423 corrects that case. This run used the initialized journal. WSL also ran out of contiguous memory for a Windows connection. Startup required operator assistance. A fresh check verified all 18 images and both database volume identities. Unattended recovery under contention remains a separate installation check.
- **Scope.** The only target was the approved test repository. No new repository, registration, plan change or Delivery result was submitted for this check. The workflow tests below used controlled records for those actions.

**Data loading · 21 December 2026 · Why the two registers differ.** The reference is the [Proposal register](#proposal), verified on 20 December with Console `e41312b` and workflow service `3c2a580`. The controlled comparison used changes based on Console `b4b1b4d` and the same service revision. Both registers use the first read for rows and counts, let the operator browse while counting continues and check original records before acting.

- Proposal searches complete OpenProject text before returning excerpts. It can count up to 100 records in one source read. A version check can confirm an unchanged search.
- Repository Control reads up to 25 verified creation or link records per source page. It can reuse list fields when the original file is unchanged. Registration can change independently in either the installation or the shared workspace. Both checks still matter because status and next action are searchable. Reusing a saved setup record alone could show the wrong action.
- The Proposal study timed the desktop. The repository comparison below timed the service and Console reader with simulated registration replies. Each supports a comparison within its own study. The timings cannot establish which register is faster.

**Waiting feedback · 21 December 2026 · Local preview.** The two-surface inspection covered 35 distinct controlled browser scenarios. The operator accepted the 21 December loading feedback preview covering 12 waits at 2560 × 1440. This review covers waiting behaviour only. Controlled delays test presentation and recovery only.

- **Design.** Repositories and Requests previously dropped both panels during paging. They retain the verified page for the same search, with progress in the footer. Confirmed retry, denial and a changed search. The readiness check previously grew from 178 to 228 px. The first action now stays 178 px wide and the repeat action stays 149 px wide. Both show progress in place.
- **Usability.** Onboarding previously showed three signals and started the review label too early. History now reports its own read while review remains disabled. Verification plan shows the eligibility check when history has finished. GitHub status and earlier creations each show one local signal. All 12 controlled waits had one visible running indicator for the task. Reduced motion and the long wait reminder were checked on opening.

**Visual review · 21 December 2026 · Local preview.** The operator accepted items 1–12 and 15–24 visually. Revisit 13–14 with Workspace Registry.

**Access changes (22) · 21 December 2026 · Updated in preview.** The panel description explains why creation or linking is disabled. Both buttons stay in the final action row. Restoring access removes the linking explanation and enables linking. A separate creation restriction stays visible when applicable. Seven desktop browser checks passed using controlled data, including denial, retry, independent availability and accessible descriptions. The permission checks are unchanged.

**Verification plan (15) · 21 December 2026 · Visual review accepted in preview.** In the Repository Control comparison, choose Plan, Review or Delivery. The first two have interactive samples. Delivery compares desktop captures. The saved plan defines instructions. Saving runs no tests.

- **Editing.** Manual actions and expectations have a 2,048-character counter and limit. The editor keeps multiline command arguments intact. A switch warns before removing saved checks. Review shows the changes and affected files first, with all files available. A 33-command example now reopens. The source file and request size limits still apply.
- **Concurrent changes.** If the saved plan changes before review, the draft remains visible. Reloading requires confirmation. Confirmation also checks the reviewed source. No earlier draft can silently replace the newer plan through this route.
- **Delivery.** Eligible completion forms can load the saved steps on request. Each observation requires an explicit result. Delivery checks the current work and plan before recording. Source sessions and approval rules are unchanged. The new form does not grant operating acceptance.
- **Evidence.** The 2560 × 1440 mixed editor example used 786 px of content in a 679 px area, down from 1,395 px. The review example showed two changed files with nine unchanged files available. The Console build and 1,292 tests, 20 focused browser cases and 66 service checks passed locally. Browser examples used controlled data. Service checks used isolated stores and simulated provider access. The installed eligibility read later returned the current plan. Changes to the plan and recording the result in Delivery were tested in isolation.

- **Previous requests (16) · Visual review accepted in preview.** Setup and verification share a timeline with the last update, request type and outcome. In a 61-request example, an interrupted read kept 25 visible, retry loaded the next 25 and scrolling reached the final 11. Returning from request 60 restored focus and position. The original pending request remained available. An access denial cleared the list and a new authorized read restored it without losing the draft.
- **Repository History (17) · Visual review accepted in preview.** The [history standard](teras-contract.md#activity-log-rules) uses the same framed notice as Governance Activity when some events remain readable. The timeline centers a failed read when no events can be shown. Registration contains workspace references and Event details contains the selected receipt. On 21 December, 13 controlled Repository checks and three Governance Activity checks passed at 2560 × 1440. They covered missing events, selection through recovery, older pages, access loss, limited tracking, confirmed empty results and independent GitHub status.
- **Before deployment · 21 December.** Creation and linking were visible. The earlier service reported lifecycle tracking disabled. The installed check above supersedes this observation for the selected connection. Other installations still require [explicit activation](repository-lifecycle-live-integration.md#source-landing-and-runtime-activation).

**Setup record (18) · 21 December 2026 · Visual review accepted in preview.** One table shows the original creation or link, visibility, completion date and checks. Request, receipt and GitHub IDs expand below it. The current registration and GitHub check stay in Repository details (4). Seven desktop tests passed, including the linked and created paths, keyboard return, unavailable registration and checking GitHub from the parent. The creation example made no extra repository request when opening setup. The installed check opened creation history and the selected repository review.

**Repository Lifecycle (19) · 21 December 2026 · Visual review accepted in preview.**
The action chooser separates GitHub access from Workspace Registry changes.
Five desktop examples cover the chooser, missing access, retry, a linked record
and confirmation. All 13 focused browser checks passed at 2560 × 1440.
The local exercise rejected changed links, verified archive, replay and
unarchive with simulated GitHub responses, and recorded both receipts.
A separate GitHub check verified one eligible private test repository using
the dedicated App. The temporary read token was revoked. The installed check
above covers the real archive and restoration. Review the
registration form separately during the [Workspace Registry walkthrough](#workspace-registry).

**Reviewed.** The [55-entry review](https://github.com/mfshaf7/governance-operations-console/pull/218) covered Requests, create or link, account and visibility, onboarding, verification, history and recovery. A separate [onboarding guide](repository-onboarding.md) describes the Registry handoff.

**20 December 2026 · Proposal coverage.** Repo Control read pages of 25 requests and checked their originals in the local preview. The independent register previously made 400 source page reads to locate two requests in 10,000 proposals. Checked the first page against the originals and the start of the next page. In the desktop check, 334 requests were counted and the original opened. GitHub was disconnected. The installed request list opened without an alert. Its empty state cannot prove a nonempty selection. See the [shared Proposal diagram](#proposal) for the request list.

**Register and workflow checks · 21 December 2026 · Local preview.** The build and 1,293 Console checks passed. At 2560 × 1440 the final build passed 21 focused cases, three additional page-size checks with sparse matches and 22 controlled workflow cases. The last-page test also confirms that closing the register cancels a later refresh. All 81 repository service checks and the API documentation checks passed. The tests cover changed files, damaged evidence and reuse of verified list fields. Controlled replies do not verify installed writes.

**Register performance · 21 December 2026 · Local preview.** A browser exercise with 1,000 generated repositories showed that moving from page one to page two started another count. Additional source page reads fell from 45 to one. The first 25 rows still need one source page. The remaining count uses 39 more. When the last match is already visible, Next becomes unavailable. An early click that finds no more matches keeps the last populated page.

**First search and repeat searches · 21 December 2026 · Local comparison.** The same generated repositories were read through the previous full records and the revised list response. Both runs used the file store, authenticated service handler and Console reader. Registration replies were simulated. There was no network round trip or live GitHub activity. Opening and searching each started with a fresh store and no saved lookup. The repeated search used the same running store. The checks compared ordered row fields across all pages and verified the counts.

- At 1,000 repositories, medians from three runs each showed the first 25 rows in 106 → 86 ms and all totals in 714 → 480 ms. A first search with no match took 686 → 460 ms. Its repeat took 677 → 89 ms.
- At 10,000 repositories, one run per version showed the first 25 rows in 662 → 588 ms and all totals in 6.30 → 3.83 s. A first search with no match took 5.26 → 4.21 s. Its repeat took 6.64 → 0.80 s. The service sent 61.45 → 5.80 MB to the Console reader across 400 pages. These sizes measure internal data. The installed timings below cover the two real records only.
- The first 25 unfiltered rows needed one source page. A full count or no match still needed 40 pages at 1,000 and 400 at 10,000. Reusing verified fields reduces repeat work. The service still reads original bytes and the Console checks both registration sources for eligible rows. Earlier restart tests checked file metadata and read 25 originals for the first page. A damaged lookup rebuilt from originals. A change between pages required a fresh read.

**Walkthrough results · 21 December 2026 · Installed and controlled checks.** The operator reviewed the revised screens against the 11 December decisions. The 24 comparison pairs used controlled records at 2560 × 1440 and 100% zoom.

| Check | Dated result | Evidence and remaining work |
| --- | --- | --- |
| Design | Passed · 21 Dec | See the waiting feedback and history reviews above. Earlier result on 21 Dec. Items 10 and 11 share a separate confirmation dialog. Item 11 shows GitHub lookup progress inside the check button. The same field appears when attaching a repository to a Proposal request. The review fits the desktop with long values and places validation below the note. Items 1 and 2 keep 13.1 px between Visibility, Technical details and Available actions, open or closed. Removed the additional 11.5 px above disclosures in 17 of the 24 examples. In item 5 both descriptions now sit 5.4 px below the title, down from 21.1 px. Item 7 uses the same title spacing and keeps optional references after Verified repository. Item 8 uses a labeled, full-width field for an editable workspace identifier. A saved identifier appears alongside the recorded repository use. Confirmation follows the notes, aligned right. GitHub status actions follow their details. An unchecked GitHub lookup no longer repeats its instructions in a disclosure. Previous requests uses the timeline’s local 24-hour time and day-first date. The operator accepted items 1–12 and 15–24 visually. Items 13–14 belong to the Workspace Registry walkthrough. The follow-up placement change for item 22 passed the preview checks. Installed desktop checks opened the register, creation and linking forms, plan editor, review, history and lifecycle dialogs. |
| Usability | Passed · 21 Dec | See the waiting feedback findings above. Earlier result on 21 Dec. Edit details and Escape keep the draft. The footer contains actions only. Both installed searches previously accepted a rejected 129th character. Both stop at 128 in the preview without counters. Creation name and purpose stop at 100 and 350. Confirmation and request attachment notes show the 1,000-character allowance. Item 9 opens the form without reading earlier requests. Creation history is available separately in Repository actions. Checked paste, editing, focus return, draft protection and standalone linking with its separate approval rule. The preview walkthrough also covered the verification plan, both history views and access recovery. The installed register stopped at 128. The creation fields retained their 100 and 350 limits. The installed plan showed zero saved checks, an empty draft and a 2,048-character allowance for each field. |
| Workflow | Passed · 21 Dec | Creation and standalone linking submit only from the final review. Proposal attachment keeps its request-specific confirmation. The server still validates the reason and builds the settings. Review pending and Activation required share the Onboarding group. Each opens the original in Registry with a different next action. Checked create, link, review, setup, activation route and Proposal confirmation using controlled records. One unverified association no longer blocks a separate verified row. The installed check read the plan without a checkout or change. The only live repository writes were the approved archive and restoration above. |
| Accuracy | Passed · 21 Dec | The earlier installed search found only one private repository and neither registered one. Both Private and Registered now return the two matching rows. A name search returned one, an absent term returned zero and clearing restored both. The visible totals and row labels agreed. Controlled access denial removed rows and counts. Changed revisions hid conflicting totals. |
| Data loading | Passed · 21 Dec | Paging keeps a pending count. Checked 25, 50 and 100 rows, including matches separated by unrelated rows. The final page stayed populated when the user clicked Next before counting finished. Earlier checks on 20 December. The old register required the full inventory and repeated page work for totals. Initial rows now supply counts and the continuation. The authenticated status read selects up to 25 keys and checks the shared revision. A replay of the two records needed 653 bytes for the shared reply versus 36,215 for the full response. Registry still rechecks originals. On the installed Console one register response supplied both rows and totals on each open. The scoped status reply was 705 bytes. The open register checked again after about 30 seconds. Closing it stopped further register reads during the next 31 seconds. |
| Performance | Passed · 21 Dec | With two repositories the five installed opens showed rows and counts together in 208, 474, 347, 412 and 338 ms. The median was 347 ms, previously 1,178 ms. One register read per open replaced separate list and totals requests. The first open overlaps other startup reads. These are observed desktop times, with no claim about a cold installation or throughput at scale. See the controlled 1,000 and 10,000 record comparisons above for the remaining cost of rare searches and complete counts. |
| Recovery | Passed · 21 Dec | Retested correction, resume, the unconfirmed result path and a delayed response using isolated requests. Denial of the register or totals clears names, selection and counts. Verified access recovery, superseded reads, invalid continuations, stale originals, retry and interrupted submissions. The repository history check verifies distinct events on both pages, preserved selection, refresh and access loss using only the requested repository’s receipts. Separate creation history checks cover a links-only page, retry, 26 requests, read-only access, return to the same page, resuming the original request and correcting an existing repository with fresh approval. |
| Verification | Passed · 21 Dec | Checked the [register](repository-onboarding.md#how-the-register-checks-a-page), [GitHub lifecycle review](repository-lifecycle-live-integration.md#what-the-review-checks) and [Delivery checks](repository-owner-setup.md#how-manual-checks-reach-delivery) against the 21 December revisions above. Installed evidence covers registration status, search, eligibility, real GitHub changes, verified reversal and reopened history. Nonempty Proposal attachment, new registration, plan edits and submitting manual evidence used controlled records. The installed request list had no pending item. See the release limits below. |

**Link review · 21 December 2026 · Local preview.** Fourteen creation, linking and Proposal cases plus fifteen account and register cases passed. At 2560 × 1440 the lookup, verified details and approval fit without clipping. Checked both repository uses, editing, a changed address, missing approval access, archived and already linked repositories, and recovery after a lost response with one submission. Both completion examples used simulated results. No GitHub changes.

**Approval review · 21 December 2026 · Local preview.** Twelve creation, history and Proposal browser cases and fifteen account and register cases passed. The separate correction and reload check passed. No live creation or role changes. For future multi-user installations, require server-enforced request, review and direct creation rights, separate requester and approver records, invalidation after changes and privately retrievable reasons. See the Repository provisioning guide under Approval scope. These capabilities remain pending.

**Release scope · 21 December 2026 · Local operator.** Include repository search,
account and visibility, creation or linking, Proposal requests, registration,
activation, history, setup and application verification. Include reviewed
verification changes and loading manual steps for eligible Delivery work.
Check access revocation, changed plans and recovery of the original request.
Install the repository service with the verified list response before switching
the Console. Roll back the Console first. No data migration is required.
GitHub account grants,
private source access and lifecycle operations depend on the selected connection
and its permissions. Keep the local and shared registration sources distinct
until migration and restore are verified. Preserve original receipt identities,
pending decisions, audit history and private operational records. Keep credentials
out of client data, shared repositories and public evidence. Derived lists must
be rebuildable. Exclude disconnected examples and test accounts. Still required
are a packaged setup and permissions check, retention and restore proof, an
authorized handoff through registration and Delivery on a fresh installation,
and unattended startup and recovery under memory contention.

### Model Operations

**Reviewed.** The [39-view review](https://github.com/mfshaf7/governance-operations-console/pull/220) and the December 18 changes covered profiles, routing, provider registration, selected history and restoration. A controlled rehearsal saved and restored a revision. Keep that approval.

**19 December.** The controlled runtime error named purpose profiles. The previous design approval remains in place except for the specific checks below.

**Inspection · 21 December 2026.** Console 336a2fc, OOS ed8eb26 and Platform f4eda1a. Followed the installed MODEL entry, both tabs, dashboard checks, profile requests, policy setup, model registrations, API setup, assignment, routes, history and configuration comparison at 2560 × 1440 and 100%.

**Preview · 21–22 December 2026.** The local comparison covers all 13 findings. The 21 December browser checks used read-only records with isolated policy preparation, history replay and controlled interruptions. On 22 December all six profile preparations were checked again. The integrated history exercise exposed a detail that remained visible after loss of routing access. The local repair was retested with a pending response. The operator accepted the four revised dialog layouts in preview on 22 December. This review preceded installation. See the installed results below.

**Installed check · 22 December 2026 · Single local operator.** [Platform #426](https://github.com/mfshaf7/platform-engineering/pull/426) (5592aef9), [OOS #469](https://github.com/mfshaf7/operator-orchestration-service/pull/469) (2c93ead0), [Console #233](https://github.com/mfshaf7/governance-operations-console/pull/233) (3c57f4de), [Security #553](https://github.com/mfshaf7/security-architecture/pull/553) (574d82d9). The four revisions were reviewed and installed together. The measurements below use the signed-in Console at 2560 × 1440 and 100%. The browser allowed reads and policy preparation. No account, permission or model assignment was changed. Earlier comparisons retain their original dates.

**Walkthrough results · 21–22 December 2026**

| Check | Dated result | Evidence and remaining work |
| --- | --- | --- |
| Design | Passed · 22 Dec | The four revised dialogs received operator approval in preview. Checked the installed request, management, impact and connection views. The main fields stay together and implementation opens from the selected decision. See the [field limits](teras-contract.md#text-limits-and-counters) and the layout measurements below. Expanded technical evidence can scroll. |
| Usability | Passed · 22 Dec | Profile search found Work Design. Its request option appeared once. The name and description accepted at most 160 and 1,000 characters. Returning from the impact review preserved the draft. Keyboard retry restored both history and local inventory after controlled interruptions. Preview tests also covered a changed policy, new requests and decision feedback. |
| Workflow | Open · 22 Dec | Before installation, five of six profiles opened policy settings. All six now prepare. Work Design reports both affected tasks. Checked the impact of an unsent edit, returned to the draft and inspected saved requests and their timelines. Applying an amendment suspends the profile until activation. The live profile went through submission, approval, creation and activation. Agent Console used it, but the approval screen could not verify activation. Even a short message failed with the local model online. |
| Accuracy | Reopened · 22 Dec | The Ollama inventory showed both advertised models. The 30 operations returned in order of latest update with no duplicates at 25, 50 and 100 per page. Search returned ten Verify model results, seven Save model routing results and two matches for gpt-6.1-sol. Selected originals matched their summaries. In a controlled clock check, routing and registration agreed when success aged past 15 minutes and when the report expired. The later live run showed conflicting results. The activation check used an older Ollama requirement while the selected route successfully used Codex. |
| Data loading | Passed · 22 Dec | Compared with [Proposal](#proposal) and [Repository Control](#repository-control). All use pages on demand and load an exact selection. The private operation journal must still verify a changed file in full. Three repeated desktop openings fetched no operation history until requested. Three groups of concurrent registry, connection and history reads succeeded. Isolated tests confirmed overlapping readers and exclusive writes. |
| Performance | Passed · 22 Dec | The first 25 operations used 4,729 bytes, previously 73,176 on the same 30 records. Across three fresh browsers, six profiles and their count appeared in 1391, 743 and 780 ms. The first routing switch took 435, 582 and 648 ms. After backup verification, profiles took 770, 745 and 622 ms and routing took 599, 644 and 507 ms. Previous ranges were 684–818 and 652–708 ms. These small samples include browser scheduling and local load. In six paired isolated runs with 10,000 records the median first page took 489 ms instead of 584 ms. Last-match search fell from 3.06 to 0.87 ms and detail after list from 468 to 0.13 ms. Retained heap rose from 15.66 to 15.87 MiB. |
| Recovery | Reopened · 22 Dec | Injected one failure each for the history page and local catalogue in the browser. Retry read the live data and did not repeat a command. The catalogue retry left profiles alone. Controlled tests also covered access loss during selection, ignored late replies, changed positions, damaged records and recovery of the original reference. See the follow-up below. Live changes took longer than the browser request. The original operation continued. One reversal needed the authenticated Console API because the screen hid the rollback action. |
| Verification | Open · 22 Dec | Checked the [workflow and read diagrams](model-operations-live-integration.md) on 22 December against the versions above. The installed checks cover both tabs, settings preparation, impact, request history, model inventory, version comparison, operation details and retry. The release passed 1,300 Console semantic checks, 31 release browser checks and 2,249 service tests. The 48 targeted and 11 shared preview checks covered the revised dialogs. A temporary Console, OOS and Platform saved routing from version 5 to 6 and restored it as version 7. Simulated providers exercised fallback. Both operations appeared in history. The later live run confirmed real profile use, model verification, Codex replies, automatic fallback and restoration. The diagram needs to reflect the recovery gap and the separate checks for policy and model availability. See the live results below. |


**Recovery follow-up · 22 December 2026.** The first review missed an initial API connection failure. A failed list read showed a spinner and an instruction to create a connection. The dialog had checked the last command error. Reopened design, usability and recovery, then retested on the same Console base. The isolated desktop used controlled replies for API connections, capability choices, policy setup, recorded setups, selected requests, implementation status, verification, runtime inventory, discovery and version comparison. Checked identical and changed versions separately. A registry denial now discards an open comparison. A later fresh comparison requires an explicit selection. Connection refresh tests checked stale results, the loss of an unsent test key on denial, and preserving confirmed outcomes on a temporary outage. The routine browser command selects the new first-read regression check. The private review includes before, denial, outage and recovery states. See the installed results above for provider reads. Account changes and live writes remain open.

**Model health follow-up · 22 December 2026.** The earlier fallback count accepted matching metadata alone and could outlast the successful check. In the desktop comparison the saved count stayed at one, the recent count fell from one to zero and the expired report showed Unknown. The registration list and model details agreed. A clock change required no additional registry request. Checked missing and mismatched reports, a newer failure, registration changes, disconnected providers and inherited routing separately. The read-only comparison used the earlier installation data. Simulated replies cover elapsed time. No provider call, routing update or registration change ran.

**Dialog review · 22 December 2026.** The first inspection covered 23 openings and seven additional cases across both tabs. At 2560 × 1440 and 100%, the populated Request Profile form needed 1,738 px in 708 px. Approved and declined examples needed 1,202 and 1,123 px in 807 px. Policy settings and impact needed 1,469 px in 727 px. The isolated comparisons now fit each of those examples without scrolling in its initial state. Expanded technical details take 921 px in 807 px. The disconnected sample adds a preview notice. Long requests and supplementary details can still scroll.

- Request Profile keeps one submission and groups data sensitivity, permitted input and limits. Manual references stay together under Technical setup.
- Manage Requests retains the decision and required Security acceptance together. View implementation reads progress for the approved request on demand, checks the revision, and groups events with verification and rollback. A failed status read can be retried without sending a command.
- Check impact opens a separate review. Returning to edit keeps the draft, including when the current policy has changed. Submit for review remains explicit.
- Saved connections show status and endpoint together before key actions. The experimental warning appears once. Keep the four fallback slots together so the operator can compare and reorder them.

**Release scope · 22 December 2026 · Installed local operator.**

- **Included.** The Console shows permissions, provider setup, model verification, routing, fallback choices, history and version recovery. Its verified session uses `/api/model-operations` and the request and runtime routes in the [workflow and read diagrams](model-operations-live-integration.md). OOS records reviews and operations. Platform supplies the reviewed policy, configuration, execution and provider connections. A signed-in operator needs access for each action. Policy approval, Security acceptance where required and activation are separate. The installed sources are listed above. The operation list uses summaries. Details come from the original record.
- **Optional and excluded.** Providers are optional. Codex needs its dedicated account and Ollama needs a reachable catalogue. API keys require Platform and Vault. Claude, DeepSeek and GLM remain experimental pending eligible accounts. Exclude development examples, credentials, test histories and prior operators’ records from distribution.
- **Data and recovery.** Keep requests, decisions, private operation records, retained configuration versions and connection identities with their respective services. Protect credentials separately. Rebuild list pages and search results from those records. Restoring routing cannot restore a key. Retention and backup coverage still need qualification. Test restoring records and reconnecting providers without carrying credentials across installations.
- **Proof.** The isolated exercise above used real service paths with temporary records and simulated providers. Confirm a provider-free start, subsequent setup, isolation, access loss and recovery before release.

**Live results · 22 December 2026 · After the Ollama and Docker updates**

The installed test used Console #234, OOS #469 and the release reviewed under Security #554. The Platform source started at #426. The desktop was 2560 × 1440 at 100%. This dated local follow-up supersedes only the workflow, accuracy, recovery and verification decisions above.

- **Profile.** Gary authored [#427](https://github.com/mfshaf7/platform-engineering/pull/427) and [#428](https://github.com/mfshaf7/platform-engineering/pull/428). The operator approved the temporary profile. A real Agent Console message used that profile and got READY from Codex at settings version 25. The activation check still said unverified. It expected the earlier Ollama 0.40.11 binding even though the current settings used a different connection.
- **Local use.** Both existing models verified after updating Ollama to 0.40.25. Two initial checks timed out without saving a change. The Agent Console rejected a short message twice with Gemma online. The instructions and surrounding context exceeded the local input budget before the model received the message. The Console showed a generic rejection. The fallback rule did not treat an oversized request as an outage.
- **Fallback.** With Ollama genuinely offline at version 26, Agent Console tried Gemma once and then used Codex at medium effort. The reply was READY. Ollama came back online. A separate device sign-in reached the real challenge and was cancelled on purpose. The existing connection still worked. No replacement login or third-party account was tested.
- **Recovery.** Some requests returned a connection error after about 12 seconds while the original operation continued. We checked each original request before proceeding. A hidden reversal action required using the same authenticated Console API. The two reviewed reversals [#429](https://github.com/mfshaf7/platform-engineering/pull/429) and [#430](https://github.com/mfshaf7/platform-engineering/pull/430) suspended and removed the temporary profile. We also cleared the merged activation branch and checkout after verifying the exact merge. Manage Requests lists the two original changes as Applied. Their implementation details show the later reversals. The current profile list confirms the temporary profile is gone.
- **Final comparison.** The Platform files match #426 exactly. The same six profiles and ten tasks remain. Settings version 28 matches version 16 except for the two updated Ollama version records and their verification references. All 15 model operation details matched history, including the two rejections and the cancellation. A new Agent Console message used the original Codex route and received READY.

**Recovery check.** Backups paused when Docker disconnected its disk during the update. After journal recovery, both fresh full copies passed independent restore checks. The next scheduled check succeeded. Profile rollback and backup recovery were tested separately.

**Follow-up.** [Platform #432](https://github.com/mfshaf7/platform-engineering/pull/432) separates route verification from the original local binding. [Service #470](https://github.com/mfshaf7/operator-orchestration-service/pull/470) limits editor guidance to a bound draft and distinguishes provider failures from access denials. Local Console tests confirmed that a lost reply triggers reads of the original request only. The original installed results appear below. Preserve the two original reversals as evidence. No additional profile change is authorized by a check.

**Installed follow-up · 22 December 2026.** After [Console #235](https://github.com/mfshaf7/governance-operations-console/pull/235) the two requests showed the correct reversal results. A short Agent Console message using the local model returned READY at revision 29. After restoring the settings, Codex returned READY at revision 30. Each response had an admission result and receipt. All 45 earlier history entries matched, alongside the two new operations. The gateway still reported an integrity failure on all six profiles because it checked the standalone provider version. This left the routing check open.

**Registered model routing · 22 December 2026 · Preview accepted.** The operator accepted the routing register, selection form and restore guidance. Earlier approval still covers the unchanged views. The disconnected desktop comparison covered six states at 2560 × 1440. An isolated check against a copy of installed revision 30 found valid assignments for all ten tasks across six profiles, including nine workflows with backups. This verified settings without contacting a provider. A separate standalone gateway test keeps its own fixed model. See [routing and restoration](model-operations-live-integration.md) and the [gateway diagram](https://github.com/mfshaf7/platform-engineering/blob/main/docs/components/governed-ai-gateway/architecture.md#model).

**Still to verify after publication.** Confirm the installed gateway reports registered routing for the saved revision. Check the profile results, provider health and real task receipts separately. Preserve the installed assignments and the original version history. These source checks do not close the live walkthrough.

### Delivery

**Scope.** [Delivery changes](https://github.com/mfshaf7/governance-operations-console/pull/221) covered stage reads, the scoped execution board and carryover. Home and Intake have additional reviewed work. The remaining steps each require their own walkthrough. The 18 December gallery’s navigation examples 57–68 await full walkthroughs. The open accuracy and recovery findings are in Work Design.

**Next.** Use the seven rows above. Trace one package from its original handoff through the applicable stages, retained records and return. Test skipped stages separately. Reconcile Home last. See [history inspection](delivery-history-inspection.md).

### Prototype Studio

**Evidence.** Six installed rows returned after clearing search. Dashboard, Candidate Promotion and Preview Runtime opened. The status check for one selection returned a rejection in both the dashboard and the dialog. Its cause is unconfirmed. A project can exist before a runtime is ready.

**Next.** Follow an idea through Studio with and without a linked repository. Compare [project, preview and promotion states](../../tests/browser/prototype-inspection-repairs.spec.mjs). Check source, advisor, runtime, closure, history and handoff to Delivery. Reconcile project totals independently of preview availability. The inspection did not launch a runtime or prepare closure.

### Product Portfolio

**Evidence.** Four products were visible live. In a controlled inventory of 1,301 products, the register returned the first 25 while the summary said zero and Publication lost its chooser when the full inventory failed. A separate search across two fields returned 101 matches at the service and no visible first page.

**Next.** Compare [listing, publication and maintenance](../../tests/browser/portfolio-inspection-repairs.spec.mjs) with the same authorized product, selection, filters and revision. Test source changes, late matches, access loss and an unavailable inventory. Verify registration in Workspace Registry and return from prior requests.

### Orchestration

**Evidence.** One admitted definition and an empty Runs list were visible live. An isolated outage produced both an unavailable message and a claim that no run was in progress. An older match in a controlled history of 10,000 runs needed 400 service calls. No live run was started.

**Next.** Check [Home, Definitions and Runs](../../tests/browser/orchestration-inspection-repairs.spec.mjs) with queued, waiting and completed runs. Verify design, qualification, the selected run, supported controls, cancellation, results and recovery. Compare exact lookup and search before loading all run details. Assess how much space each task needs.

### Lifecycle Transitions

**Evidence.** The read-only view showed three routes, Proposal to Prototype, Proposal to Delivery and Prototype to Delivery. Denial and outage each produced “No matches” alongside missing evidence. A controlled search for an older entry took 400 calls across 10,000 records.

**20 December 2026 · Proposal coverage.** The local preview reads one handoff route at a time. In 10,000 proposals the count and final result matched the original 3,333 Delivery handoffs. A separate desktop test found a late title among 333 handoffs. Installed lists reported seven Delivery and three Prototype handoffs. Verify the journal during the Lifecycle review. See the [shared Proposal diagram](#proposal) for handoffs.

**Proposal handoffs · 20 December 2026 · Preview.** Both new failure paths use the shared layout. A failed search hides the footer while the register has no results. Retry preserves the query and focuses the register. If the handoff totals fail, recovery restores the routes and keeps focus inside the dialog. The existing Workflow journal has separate error and paging controls. Check those during the Lifecycle walkthrough.

**Test coverage · 20 December 2026.** The Proposal sample lacked the observation time and the keyboard test counted metadata rows. The corrected tests on the Proposal branch check the transitions table separately and supply the observation time. All eight passed at 2560 × 1440. This verifies the affected paths only. See the [Proposal recheck](#proposal).

**Next.** Check the [journal and its original records](../../tests/browser/lifecycle-inspection-repairs.spec.mjs) for each route. Separate observed movement from a recorded decision. Compare complete, denied, absent and stale history. Verify links back to the responsible workspace. Measure rebuilding the journal separately from reopening a recent result.

### Workspace Registry

**Lifecycle form · 21 December 2026 · Pending walkthrough.** Item 19 covers the Repository Control dialog. Review **Retire workspace registration** and **Restore workspace registration** from Registry itself and from [Repository Control](#repository-control). Confirm both paths open the same record and intended action. Check that the form explains who is affected and that GitHub access stays unchanged. Review its size, spacing, wording, required fields, confirmation and loading feedback. Test cancellation, a changed or unavailable record, retry and success. Verify the result in Registry history and the updated status in Repository Control.

**Evidence.** The first register page had 25 rows and the next had six. Details added 11 other rows. Eight earlier tests counted both tables. Narrowing the selector in isolation resolved those failures. An unavailable inventory can withhold records. The failure view offered both refresh and retry.

**Next.** Check the [register and related dialogs](../../tests/browser/registry-inspection-repairs.spec.mjs) against exact records. Follow repository onboarding and product and component registration through classification, eligibility, promotion, activation, history and lifecycle changes. Verify private scope, later pages, independent failures and one clear way to recover. Compare register width with Repository Control.

### Dev Integration

**Evidence.** Seven profiles appeared live. Repeated openings sent duplicate initial history requests. An isolated access denial left prior details visible. See the [preview repairs](#preview-repairs) for that limited scope.

**Next.** Retest with an authorized identity change. Follow profile request, admission, runtime state, handoff and operation history independently. Check search, incomplete counts, unavailable dependencies and recovery while a dashboard is open. Decide the register and dialog sizes separately.

### Governed Releases

**Evidence.** Four products appeared live. Initial history reads repeated. Denied access in isolation left details visible. The [preview repairs](#preview-repairs) cover the read path. No release or approval was requested.

**Next.** Walk from product selection to readiness, approval, supported actions, outcome, history and recovery in a safe environment. Verify permissions and changing prerequisites before enabling an action. Compare register space with each decision dialog and measure first and repeat history reads.

### Home

**Evidence.** The recent activity feed displayed eight items and warned of incomplete coverage. Two observed reads took 9.42 s and 7.64 s. Operating work took 5.62 s and 4.70 s. The feed and the work list can complete independently.

**Next.** Compare each event to the selected original and the full activity history. Separate missing evidence from collection time limits. Check the advisor, loading, scrolling and partial results. Count actions and packages independently. Reconcile with the other six Delivery areas after their reviews.

### Intake

**Evidence.** The archive showed 25 records. Inspect opened the original handoff summary. Two register responses took 3.19 s and 605 ms. The reviewed summary and separate lookup of the original provide a comparison for other registers.

**Next.** Verify that Recorded and Unverified use the same workspace and search. Include a later match, a missing receipt, denial, a changed selection and a completed handoff. Compare totals against independent originals. Establish which work was reused between reads before drawing a performance conclusion.

### Work Design

**Evidence.** All packages showed 25 records. One opened the Hub and Context Session. Another repeatedly failed a change-control read with a message about applying a change. This wording remains open. A separate stale Hub result after Apply has a [preview repair](#preview-repairs).

**Next.** Follow Context Session, diagram, saved snapshot, brief, review, application and return. Check current and completed work, permissions, interruption and retry. Distinguish an unavailable original from a failed change. Reconcile Hub, overview and register with the same item after reopening.

### Refinement

**Evidence.** One current entry opened. Two other package lookups failed because a trusted Work Design handoff was required. Their history has yet to establish whether they entered Refinement.

**Next.** Compare the current packet with a known completed one and a skipped stage. Verify the Hub, decisions, history, selection and return. Separate a missing handoff, unavailable source, denied access and an unsupported older record before reporting a defect.

### PI Planning

**Evidence.** Overview, planning attention, iterations and epics opened. One planning read took 4.14 s. Leaving rapidly cancelled another read.

**Next.** Check a large increment, unplanned work, changes to the calendar, cross-page dependencies and both forms of work identifier in carryover. Compare the selected plan, totals and original after return. No incorrect live carryover has been established.

### Execution

**Evidence.** The board, Family Map and Find Work Tree opened. The inspection observed separate planning and change-control requests. It did not execute a command.

**Next.** Check large lanes, per-column searches, cross-period dependencies, blockers, work sessions, completed records and Technical Plan review. Confirm that an activity opens the exact plan, returns to the selected event and preserves the period. Compare missing, outdated and denied records.

### Catalog

**Evidence.** Two tables showed five and three records. One response took 111 ms. These are samples of the observed categories.

**Next.** Compare every category independently with its source. Include the PI chooser, an individual outage, stale edit, denied edit and confirmed result. Verify that the controls offered reflect the available history.

### System Health

**Reviewed.** The [10 December review](https://github.com/mfshaf7/governance-operations-console/pull/219) covered service diagnostics, recovery guidance and the read-only advisor inside Primary Console. An explanation from an advisor cannot establish recovery of a service.

**Next.** Check status, age, affected operations, selected service and recovery instructions when a dependency is late or unreachable. Verify that the advisor uses the selected evidence and requires a connected model when invoked. Measure the cost of returning to the panel.

### Governance Activity

**Reviewed.** The [18 December timeline](https://github.com/mfshaf7/governance-operations-console/pull/225) covers the recent list, history, selected event, filtering and continuation. The installed history opened in 81 ms. Scrolling requested older events using the same end time and returned in 37 ms. Including record lookups changed the request.

**Next.** Compare event identities, sources and order across a new arrival, a missing search, a late match, date boundaries, denial and retry. Confirm selection on return. One continuation cannot establish completeness of the entire history.

### AI Activity and advisors

**Proposal context · 20 December 2026 · Preview.** The [shared Proposal diagram](#proposal) covers the counts and examples supplied to the advisor. It does not verify model responses or AI Activity History.

**Evidence.** AI Activity History opened. Separate tests cover concurrent reads, stale replies, access denial and omission of stored results. The read inspection sent no live advisor request. Delivery activity and governance events have independent sources.

**Next.** Verify the source item, result and return destination for each supported activity. Exercise both agent positions and each embedded advisor in its own workspace. Check explicit user requests to draft, permission limits, unsent text, model unavailability and recovery. Keep final user decisions explicit.

### Source editor and import

**Evidence.** The [editor contract](source-editor-and-import.md) covers shared editing, file import, private drafts, acceptance and separate delivery. The [30 November change](https://github.com/mfshaf7/governance-operations-console/pull/212) kept source-only projects editable. This is limited implementation evidence.

**Next.** Walk through both Prototype and Delivery, manual text and import, a runnable project and a source-only project. Verify conflicts, interrupted save, private access, reopen, unsaved close, review of the exact draft and delivery outcome. Record which paths have actually run.

### Shared interface patterns

**Reviewed.** The 6 and 18 December reviews established common controls, metadata tables, panel actions, loading, error recovery and timelines. Preserve justified exceptions such as Primary Console controls. Each new use still needs inspection in its own layout.

**Next.** Check every visited caller against the [workbench contract](operation-workbench-contract.md). Include small panels, hover and focus edges, variable content, disclosure, primary actions, bottom controls, paging and return from nested dialogs. Trace a shared defect to affected callers. Keep unaffected approvals.

## Preview repairs

**22 December 2026.** Model Operations moved to [installed results](#model-operations). The accepted Proposal and Repository Control repairs shipped together on 21 December. See their dated installed results above. Primary Console and Lifecycle checks remain separate.

| Area | Observed before | Verified in preview | Still required |
| --- | --- | --- | --- |
| Primary Console | The new priority pages had poor contrast in Focus and crowded Retry in both panels. | Page numbers match, failure messages have a separate action and Retry keeps focus inside the panel. | Installed opening passed. Repeat the controlled failure and Retry on the installed version. Revisit the old empty selection prompt in the Primary Console walkthrough. |
| Lifecycle Transitions | The new handoff search retained an empty footer on failure. The totals error occupied a narrow strip. | Both messages and actions are grouped. Retry restores the search or navigation with focus in the register or dialog. | Installed opening passed. Repeat the controlled failure and Retry on the installed version. Check the older Workflow journal separately. |

**19 December 2026 · isolated build based on c73903b · awaiting operator review.** The installed observations remain the comparison for these three repairs. The controlled run finished at 07:03 MYT. It covered 1,262 automated tests and 20 selected browser cases with eight pairs of desktop examples. These results do not verify changes to live accounts or live writes.

| Area | Observed before | Verified in preview | Still required |
| --- | --- | --- | --- |
| Dev Integration | A denied read left prior detail visible. Opening history started the same request twice. | Denial clears the list and detail. A temporary outage can retain a verified result with actions disabled. The initial history request ran once. | Check an identity change, recovery, counts and the installed request sequence. |
| Governed Releases | A denied read left prior detail visible. Missing coverage could resemble a zero. | Denial clears protected records. Unavailable or incomplete results stay distinct from a verified zero. | Recheck permissions, first history load and counts on the released version. |
| Work Design | The Hub retained a count of zero after a confirmed change. Reopening showed three. | The Hub checks the same original and refreshes the summary and counts. A failed or mismatched check can be retried without applying the change twice. | Verify reopening and adjacent views. Check the separate incorrect read error message. |

## Evidence log

Use the most recent applicable entry for the **same check and scope**. A later report about a different task leaves earlier approvals intact. Record the calendar year on every export. When the year changes, qualify prior dates in the tables before adding new results. The tables above hold current status. Earlier reports explain the evidence available at that time. Superseded experiments and historical task lists supply no instructions for the next walkthrough.

| Date in 2026 | Reference | What the evidence establishes |
| --- | --- | --- |
| 1–8 November | [159](https://github.com/mfshaf7/governance-operations-console/pull/159), [160](https://github.com/mfshaf7/governance-operations-console/pull/160), [167](https://github.com/mfshaf7/governance-operations-console/pull/167), [171](https://github.com/mfshaf7/governance-operations-console/pull/171) | Earlier interaction, loading, onboarding and record repairs. The later full walkthroughs still need their own decisions. |
| 2 December | Historical inspection | 1,003 overlapping inventory entries include contributors, dialogs, tabs and views. Use them to find callers. The old row states cannot measure current completion. |
| 6 December | ecc3260 · 214 | Primary and shared design decisions. System Health followed separately. |
| 7–10 December | [215](https://github.com/mfshaf7/governance-operations-console/pull/215) through [219](https://github.com/mfshaf7/governance-operations-console/pull/219) | Proposal, Repository Control, System Health and register refinements. |
| 11 December | 6144e7e · 220 | Model Operations review. The original full Model and Repository comparison galleries were unavailable during recovery. The release records still establish the reviewed scope. |
| 12–16 December | 4b3c377 · 221 through 254b997 · 224 | Scoped Delivery work, Primary attention and work sessions. The complete earlier Intake pilot source and proof were unavailable. Preserve the accepted direction and repeat measurements. |
| 18 December | Proposal read comparison · c73903b | Handoff uncertainty, search coverage, paging and scheduling measurements. A trial remains separate from a release. |
| 18 December | c73903b · 225 | Operator acceptance of the completed visual examples in the 99-example review. Pending navigation examples remain outside that acceptance. Published read-only examples included Proposal, Model, Governance Activity and Delivery history. |
| 19 December | Consolidated read inspection · c73903b | 98 addresses examined. 53 returned a live success at least once, four returned live errors only and 41 had no observed live response. Success alone establishes neither accuracy nor task completion. Reopened Model Operations error wording. |
| 19 December | Local repair comparison · c73903b plus unpublished changes | The three preview results above. No operator acceptance or publication recorded for those changes. |
| 19 December | Proposal second walkthrough · preview | Earlier failures reproduced on the published source. Local handoff recovery, full note search, page protection and measured first use. No release or operator acceptance yet. |
| 20 December | Proposal design · 670e7d3 plus unpublished changes | Scoped follow-up to the 10 December approval. The shared metadata table now reserves space for the status pill. Compared all nine preview records at 2560 × 1440. See the dated Recorded facts comparison and review the installed result after publication. |
| 20 December | Proposal reads · Console 670e7d3 and service 1c9b720 plus local drafts | Repaired search, history, repeated downloads and capture limits. All four large-title cases counted in preview. High-volume handoffs, requests and installed performance remain separate checks. |
| 20 December | Proposal desktop preview · same local drafts | The operator accepted the normal design. At 2560 × 1440, four screenshots show poor contrast in Focus and inconsistent failure layouts across Focus, Pulse and Lifecycle. Mouse and keyboard retries restored data. After Enter, focus left all three panels. This prompted a comparison with the baseline. |
| 20 December | Connected views · Proposal preview based on 670e7d3 | The draft introduced page navigation, Retry for the priority lists and two handoff failures. The revised preview passed mouse and keyboard checks for both lists and handoff search, plus keyboard recovery for totals. Five desktop pairs document the differences. Check these specific changes after publication. Older wording and journal controls stay with the respective walkthroughs. |
| 20 December | Visual review · Proposal preview based on 670e7d3 | The operator accepted the five corrections to the Focus page label, Focus and Pulse recovery, Lifecycle handoff search and handoff totals. The two connected surfaces retain their independent walkthroughs. |
| 20 December | Installed Proposal update · 6e530f9 and dd6a710 | The earlier row still described the preview. The installed list, totals, History, reopen, access retry and concurrent reads now have separate results above. The approval for the earlier five corrections stands. |
| 20 December | Local follow-up · maintenance/proposal-close-1220 | The operator accepted the revised search layout. Rechecked the opening delay and the paired correction. The register and service changes remain in preview. |
| 20 December | Proposal search review · maintenance/proposal-close-1220 | The operator identified search as the only visual correction. Keep the four workflow counters. Remove the counts from both searches and retain the input and service limits. Eight focused browser tests passed, covering empty and full fields, long input, replacement, selection and the saved text counters. |
| 21 December | [Proposal](#proposal) and [Repository Control](#repository-control) · Console e8431262 | The waiting changes and register repair moved from preview to the installed desktop. Proposal retained page one during the next read and distinguished a save from an outcome check. Both previously incomplete repository searches matched both registered private rows. GitHub confirmed archive and restoration for one authorized test repository. The installed history linked the two events. See the release limits above for untested writes and assisted startup. Review Model Operations next. |
| 21 December | [Model Operations](#model-operations) · Console 336a2fc | Preserved the 18 December dashboard review. Reopened saved field feedback and expanded the runtime error follow-up after checking both tabs. The inspection identified policy, local inventory and concurrent read failures. |
| 22 December | [Model Operations](#model-operations) · local preview on Console 336a2fc, OOS ed8eb26 and Platform f4eda1a | The first review moved six checks to preview and left performance and verification partial. The dated results above record policy preparation, catalogue reads, operation ordering, recovery and the size reduction. Review before publication. |
| 22 December | [Model Operations](#model-operations) · follow-up on the same three bases | The earlier memory-only test missed repeated file verification on selection. Shared one verified revision, retested at 30, 1,000 and 10,000 records, and repaired an exposed operation after denial. Performance moved to Preview. Verification stays Partial until installed checks. |
| 22 December | [Model Operations](#model-operations) · dialog recovery | Reopened the first-read and permission checks after finding the connection spinner. Verified recovery in the local preview. The earlier version comparison could return after routing access was withdrawn. It now requires a fresh selection. Installed verification remains partial. |
| 22 December | [Model Operations](#model-operations) · model health | Corrected the fallback count and checked expiry across routing and registrations in the desktop preview. Installed verification remains partial. |
| 22 December | [Model Operations](#model-operations) · controls and dialog layout | Checked settings refresh, changed connections, recovery and routing across temporary services. Corrected the guide for decision evidence and event history. Identified four dialog layouts for review. Verification remains partial. |
| 22 December | [Model Operations](#model-operations) · dialog revisions | Grouped request permissions and saved connection details. Separated implementation from approval and policy impact from editing. Checked draft retention, security decisions and read-only retry. The operator accepted the four revised layouts in preview. Installed verification remains open. |
| 22 December | [Model Operations](#model-operations) · Console 3c57f4de | The seven preview checks moved to six installed passes and one partial workflow result. Verification stays partial. The installed read, preparation and recovery results above supersede the preview. Changes to real profiles and provider accounts still need controlled targets. |

When a result changes, update the specific cell and its evidence date, then append a dated entry with the previous decision, new observation, expected behavior, scope, revision, proof and next action. Retire any superseded instruction from the current view. Keep the original evidence available for comparison.
