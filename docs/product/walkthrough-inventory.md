# Console walkthrough inventory

**Inventory updated 20 December 2026 · Next review — [Proposal](#proposal)**

The operator accepted the normal [Proposal](#proposal) layout on 20 December. The new Proposal pages in [Focus and Pulse](#primary-console) and [Lifecycle handoffs](#lifecycle-transitions) passed their recovery checks in preview. The operator accepted all five visual corrections in Proposal preview checks on 20 December. Installed verification remains open. The three earlier [preview repairs](#preview-repairs) still await operator review. [Future release inventory](#future-release-inventory) tracks what each workflow will need when shipped.

## Review status

Dates in these tables are from **2026**. Each cell dates the evidence behind its current status. This can be the date of the release or report if the exact test time is unknown. Pending means no qualifying evidence yet. Updating the inventory does not renew an earlier pass. Select a surface for the evidence, limits and next check. Delivery has seven [separate reviews](#delivery-areas). A release can contain a repair while the rest of the surface still awaits review.

| Surface | Design | Usability | Workflow | Accuracy | Data loading | Performance | Recovery | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [Primary Console](#primary-console) | Passed · 06 Dec | Passed · 06 Dec | Partial · 19 Dec | Open · 20 Dec | Open · 20 Dec | Open · 20 Dec | Preview · 20 Dec | Partial · 19 Dec |
| [Proposal](#proposal) | Passed · 20 Dec | Preview · 20 Dec | Preview · 20 Dec | Open · 20 Dec | Open · 20 Dec | Open · 20 Dec | Preview · 20 Dec | Partial · 20 Dec |
| [Repository Control](#repository-control) | Passed · 11 Dec | Passed · 11 Dec | Partial · 19 Dec | Open · 20 Dec | Open · 20 Dec | Partial · 19 Dec | Open · 19 Dec | Partial · 19 Dec |
| [Model Operations](#model-operations) | Passed · 18 Dec | Reopened · 19 Dec | Partial · 19 Dec | Open · 19 Dec | Partial · 19 Dec | Partial · 19 Dec | Open · 19 Dec | Partial · 19 Dec |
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
2. **At every screen you actually visit**, look across the other columns too. Use 2560 × 1440 at 100% for this review. Capture before and after examples for visual changes. Check the loaded and intermediate state, panel hierarchy, spacing, text, actions, counts, focus, feedback and return path. Keep track of tabs, dialogs, advisors and states you did not reach.
3. **When something looks wrong**, reproduce it. Compare the current contract, the last accepted example and other users of the same component. Distinguish a deliberate exception, a stale test, a missing prerequisite and a product defect. Keep an unconfirmed observation as a question with the next test.
4. **Reopen only the affected check.** Record the date, surface, exact view, observed and expected result, revision and evidence. Preserve previous passes and list other affected callers. Address a confirmed regression before depending on the affected behavior. Discuss a change to an approved pattern before implementing it.
5. **After repair**, repeat the failing case and the adjacent states. Update the row and append the result, including the test, operator decision, release reference and what was actually verified live. Carry remaining limits forward. An isolated pass can move a fix to Preview. Record publication and live verification separately.
6. **Before marking a significant workflow complete**, verify its diagram against the revision you tested. This applies when a task crosses screens or services, shares or stores data, or depends on an approval, handoff or recovery path.
   - Reuse a diagram that matches the flow. Correct it if the behavior changed. If none covers the flow, add one to the relevant product guide. Link the same diagram from the affected views. A button or dialog within a covered flow needs no separate diagram.
   - Show where the task starts, which systems it depends on, who holds the original record, what each screen receives and how updates reach it. Show applicable decisions, failures, access loss and how to recover safely. Follow the [architecture change rule](architecture/README.md#change-rule) for changes to the system model.
   - Under **Verification**, record the diagram link, date checked, revision, implementation status and paths actually verified. Distinguish a planned design, a tested preview and verified installed behavior. Leave the affected check open if coverage is missing or inaccurate. Keep earlier approvals and dates when applying this rule on the next visit.
7. **Check every affected screen.** Follow a changed read or control through its other callers, including secondary dialogs and background refresh. Repeat the failing case, its successful alternative, keyboard use and access loss where relevant. Fix regressions introduced by the change. Record unrelated issues against their own surface. Add the smallest meaningful automated regression checks and confirm the routine test command actually discovers and runs them.
8. **Update the [future release inventory](#future-release-inventory)** in this surface's evidence before finalizing. Include what ships, what is optional or excluded, and the evidence still needed. Carry an unresolved item forward with its next check. Update the existing entry when revisiting a surface.
9. **Before moving on**, refresh this inventory and the review copy from the same revision. Keep private evidence outside the repository. Reconcile additions or renamed surfaces with the [operator map](architecture/views/02-operator-surfaces.md) and current navigation.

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
| Design | Compare the primary layout, modal width and height, hierarchy, panel order, metadata, buttons, clipping, scroll and keyboard focus with the [design profile](design-profile.md) and [Teras rules](teras-contract.md). |
| Usability | Walk the task without external instructions. Check terms, defaults, automatically available values, next action, outcome and return. For every text input and text area inspect [limits and counters](teras-contract.md#field-rules), including later steps, restored drafts and pasted text. Check the small count below the field, used and maximum characters, remaining space in parentheses, exact boundary, edits and submission rules. |
| Workflow | Follow the original item through every applicable entry, nested step, advisor, decision, handoff, history and return. Verify that a user can finish the job and that restricted actions stay restricted. |
| Accuracy | Compare status, totals, search, membership, ordering, scope, timestamps and access with the original source. Distinguish unknown, partial and verified zero. |
| Data loading | Use the [read checklist](register-read-model.md#walkthrough-checklist). Trace who supplies each field, duplicate requests, work done while hidden, cache refresh and updates across open views. |
| Performance | Compare the same data and permissions before and after. Separate first rows, totals, detail and search. Measure first use, repeat, growth and competing requests. Record workload, target, timings, request counts, work and memory where relevant. |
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

**Release scope · 20 December 2026 · Candidate, installed proof pending.**
Include capture, triage, review, search, history and handoff. The Console
uses the authenticated workflow service and Workspace Proposals in OpenProject.
Repository linking, Prototype and Delivery depend on the chosen route.
Retain authoritative proposals, decisions, handoff receipts and the private
journal. Rebuild derived summaries from their sources. Exclude preview records
and developer credentials. Confirm first use, access changes, recovery and
both handoff routes on a clean installation. The diagram below covers the
shared read used by the Primary Console, Lifecycle and repository requests.

**Shared read diagram · 20 December 2026 · Preview.** [How the Console reads proposals](proposal-live-integration.md#repository-requests-and-whole-console-reads) follows the unpublished Proposal changes on `maintenance/proposal-read-1219` based on Console `670e7d3` and workflow service `1c9b720`. Verified with simulated records across Pulse, Focus, advisor context, repository requests and handoffs. Checked first use, edits, restart, denied access and retry. The register and original record use separate reads. Diagram review and installed checks remain open.

**Reviewed.** The [first walkthrough](https://github.com/mfshaf7/governance-operations-console/pull/215) covered 38 review entries including capture, register, Hub, triage, disposition, handoff and advisor recovery. Preserve the Hub current action, separate History panel and footer. The 18 December installed check opened a closed Proposal, visited History and returned to the Hub.

| Specific check | Evidence date | Evidence and next action |
| --- | --- | --- |
| Interface and wording | 10 Dec 2026 | The 7–10 December approvals remain in effect after the 18 December release. Preserve the [approved task flow](domain-contracts/proposal.md). Recheck the screens touched by read changes. |
| Recorded facts | 20 Dec 2026 | The 10 December design check reopened for pill placement only. In Proposal Record, inspect PR-740. Each Evidence value should wrap beside its status, preserving the gap and the right edge. The local browser test failed before the repair and passed after it. The other layout decisions stand. |
| Handoff safety | 19 Dec 2026 | The published build offered Start while a check was pending. The local preview verifies the proposal, version and packet. Missing, denied or mismatched responses keep Start locked. Retry reads status only. The workflow service rejects a second application ID under the same lock as the first write. |
| Search and paging | 20 Dec 2026 | Register search checks the complete triage and decision notes beyond the excerpt. Page and count results matched source records in controlled lists up to 10,000. A moved boundary requires a first-page refresh. The 19 December issue with multiple presses of Next was resolved in preview. See Search at scale below. |
| Totals and first use | 20 Dec 2026 | On 18 December the installed study reconciled 48 originals, including three retired outside Total. Across eight simulated openings per build the first rows appeared at a median 0.964 s instead of 1.356 s. Rows and totals together took 1.389 s instead of 1.356 s. Opening still reads the visible 25 and scans for totals independently. |
| Recovery and navigation | 19 Dec 2026 | Desktop checks cover [completed and interrupted handoffs](../../tests/browser/proposal-completion.spec.mjs), [Studio incubation](../../tests/browser/proposal-studio-incubation.spec.mjs), linked and new repository choices, direct Delivery, capture recovery, access loss and History. See the 20 December recheck for preview results and remaining issues. |
| Search at scale | 20 Dec 2026 | A last match and an empty search previously needed 16 presses of Next in 10,000 examples. The preview needed none. All 42 first-page and total comparisons agreed. One pass examined 10,000 rows instead of 20,000. A broad search starts with up to 100 source records. Check real response time before adopting this elsewhere. |
| Record and History | 20 Dec 2026 | Both routes originally failed when the source returned 101 or 500 visible events together. Both local routes now open. With 1,000 events, all were returned once using either source format. A new opening checks activity even when the record version is unchanged. Access loss and a changed version block continuation. Full reads still have a 20-provider-page limit. |
| Capture Proposal | 20 Dec 2026 | Local desktop preview. Small counters below both fields show usage and remaining space. The title stops at 120 and the description at 4,096. Checked typing, paste, replacement, deletion, Unicode, interrupted submissions and server limits. The comparison is in Proposal preview checks. |
| Workflow text areas | 20 Dec 2026 | Open design check. Summary, Decision notes, Route rationale and Handoff notes have a 2,000-character rule and inline counts. Review the below-field counter and editing behavior against the shared field rules. Preserve existing over-limit drafts and submission safety. The separate Capture check does not cover these fields. |
| Focus priority search | 20 Dec 2026 | Preview. One request after opening for a late title among 10,000, with one access check and no repeat source rows. One visible page can include all three categories of Proposal action in a single page request, including when other work appears between them. Checked interrupted reads, access loss, literal matches, page boundaries and order. |
| Overview consumers | 20 Dec 2026 | Preview. All 6,667 actions matched their original links and evidence for 10,000 mixed proposals. Checked Pulse, advisor context, requests and handoffs. At 100,000 mixed proposals the old preview stopped at 2,700. The new summary counted all 100,000. Inspect, History and register totals still have separate reads. |
| Summary cost and recovery | 20 Dec 2026 | Preview with simulated records. At 100,000 the initial summary took 7.93 s and a repeat took 9 ms. Five simultaneous requests shared one build at 10,000. A new process reused the saved file after checking access. One edit read 100 rows with distinct times and 100,000 with tied times. An outside edit that preserves the total and newest update can escape the quick check until a full recheck. At 48 mixed proposals the median first summary and Focus page took 58.9 ms versus 11.6 ms before. Measure installed load, first use and the full check on access after an hour. |
| Repeat reads and access | 20 Dec 2026 | The installed check previously downloaded the same 25 IDs six times. In preview unchanged list checks returned no body. The list paused under Inspect. Reopening and writes make fresh reads. The installed session expired during the earlier check. Reverify protected reads separately. |

**Desktop recheck · 20 December 2026 · Preview.** On this branch the 90-second refresh used to reset the selection and access loss left the title in Source and evidence. The first repair kept the selection but reset the list position. The revised build kept the sixth item selected, visible and focused at the same scroll position after 93 seconds with 301 simulated proposals. Focus checks the action ID against the current page, hides the previous details while checking, uses the current title after edits and closes the dialog if the action disappears. A denied summary or page clears protected results. Restoring access leaves the dialog closed. Pulse, Repo Control and Lifecycle Transitions also cleared the sample on denial. Screenshots compare both builds at 2560 × 1440.

**Test coverage.** The Proposal branch includes the corrected Retry and access checks. The Lifecycle tests date the sample and target the transitions table. All 61 Proposal and 12 related browser checks passed in preview at 2560 × 1440. After the final CSS spacing change, nine focused Proposal cases and all 12 related cases passed again. These include five refresh and access checks and both outcomes for interrupted captures that exceed the new limits. The earlier 13-case browser suite overlapped with these checks. The 104 service tests and 1,279 Console checks passed. A repeat comparison matched 6,667 actions and 3,333 handoffs from 10,000 simulated proposals. Production access and latency remain unverified for this change.

**Design · 20 December 2026 · Passed.** The operator accepted the normal Proposal design shown in preview. The subsequent desktop comparison found separate issues in [Focus and Pulse](#primary-console) and [Lifecycle handoffs](#lifecycle-transitions). The operator accepted all five before and after comparisons in Proposal preview checks under Connected views on 20 December. They cover only paths introduced in the Proposal batch. The Proposal branch includes the desktop regression cases in proposal-page-recovery.spec.mjs.

**Next.** Check the shared diagram. Confirm installed access, original records, simultaneous reads and the cost of rechecking the source. Keep the existing Hub. No publication yet.

### Repository Control

**Reviewed.** The [55-entry review](https://github.com/mfshaf7/governance-operations-console/pull/218) covered Requests, create or link, account and visibility, onboarding, verification, history and recovery. A separate [onboarding guide](repository-onboarding.md) describes the Registry handoff.

**20 December 2026 · Proposal coverage.** Repo Control now reads pages of 25 requests and checks their originals in the local preview. The independent register previously made 400 source page reads to locate two requests in 10,000 proposals. Checked the first page against the originals and the start of the next page. In the desktop check, 334 requests were counted and the original opened. GitHub was disconnected. Verify against the installed service. See the [shared Proposal diagram](#proposal) for the request list.

**Open.** In isolation, a stale request could disappear from the list while the count warned that the source was unavailable. A large inventory also blocked both repository calls. A retry restored rows before totals. Counts repeat inventory and registration work. Compare the same account, query and selection across both responses. Check private scope and later pages. A disabled lifecycle service can legitimately limit history. The read inspection did not submit application verification.

### Model Operations

**Reviewed.** The [39-view review](https://github.com/mfshaf7/governance-operations-console/pull/220) and the December 18 changes covered profiles, routing, provider registration, selected history and restoration. A controlled rehearsal saved and restored a revision. Keep that approval.

**Reopened on 19 December.** Only the Local model runtime error wording is reopened under usability. A controlled failed read named purpose profiles while Retry referred to runtime inventory. Check the failed resource and correct retry destination, preserve the other settings and repeat the error and recovery. The dashboard layout remains accepted. This classification records a finding, without revoking the operator's previous approval.

**Next.** Verify automatic refresh and [history selection](../../tests/browser/model-history-usability.spec.mjs) under a changed revision, provider contention and a lost connection. The live sample had six profiles. One routing attempt and a separate connections read returned unavailable. Recheck each provider separately before attributing the failures to contention.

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

**20 December 2026 · Proposal coverage.** The local preview reads one handoff route at a time. In 10,000 proposals the count and final result matched the original 3,333 Delivery handoffs. A separate desktop test found a late title among 333 handoffs. Confirm receipt matching against the installed journal before closing. See the [shared Proposal diagram](#proposal) for handoffs.

**Proposal handoffs · 20 December 2026 · Preview.** Both new failure paths use the shared layout. A failed search hides the footer while the register has no results. Retry preserves the query and focuses the register. If the handoff totals fail, recovery restores the routes and keeps focus inside the dialog. The existing Workflow journal has separate error and paging controls. Check those during the Lifecycle walkthrough.

**Test coverage · 20 December 2026.** The Proposal sample lacked the observation time and the keyboard test counted metadata rows. The corrected tests on the Proposal branch check the transitions table separately and supply the observation time. All eight passed at 2560 × 1440. This verifies the affected paths only. See the [Proposal recheck](#proposal).

**Next.** Check the [journal and its original records](../../tests/browser/lifecycle-inspection-repairs.spec.mjs) for each route. Separate observed movement from a recorded decision. Compare complete, denied, absent and stale history. Verify links back to the responsible workspace. Measure rebuilding the journal separately from reopening a recent result.

### Workspace Registry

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

**20 December 2026 · Proposal preview based on 670e7d3 · normal layout and five visual corrections accepted.**

| Area | Observed before | Verified in preview | Still required |
| --- | --- | --- | --- |
| Proposal | Long text displaced 11 status pills. Focus lost the selection on refresh and retained open details after access was withdrawn. | All 15 pills stayed at the right edge, even with a 350-character value. Focus kept the selection on refresh and closed source details after denial. | Keep the approved layout and verify the installed version after publication. |
| Primary Console | The new priority pages had poor contrast in Focus and crowded Retry in both panels. | Page numbers match, failure messages have a separate action and Retry keeps focus inside the panel. | Verify recovery after publication. Revisit the old empty selection prompt in the Primary Console walkthrough. |
| Lifecycle Transitions | The new handoff search retained an empty footer on failure. The totals error occupied a narrow strip. | Both messages and actions are grouped. Retry restores the search or navigation with focus in the register or dialog. | Verify recovery after publication. Check the older Workflow journal separately. |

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
| 20 December | Visual review · Proposal preview based on 670e7d3 | The operator accepted the five corrections to the Focus page label, Focus and Pulse recovery, Lifecycle handoff search and handoff totals. The two connected surfaces retain their independent walkthroughs. Publication and installed checks remain separate. |

When a result changes, update the specific cell and its evidence date, then append a dated entry with the previous decision, new observation, expected behavior, scope, revision, proof and next action. Retire any superseded instruction from the current view. Keep the original evidence available for comparison.
