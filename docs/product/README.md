# Governance Operations Console Record Index

Status: approved source-baseline contract index.

This directory owns the product-local architecture and design records
transferred from Workspace Prototype Studio with the approved source baseline.
Most workflows remain local or fixture-backed, while separately admitted live
adapters are documented explicitly. This repository is the durable home for
current and future product changes.

## Read Order

For a walkthrough, use the [current inventory](walkthrough-inventory.md) to
locate the last decision, its evidence and any outstanding checks. Before
finishing a significant workflow, follow the [diagram check](walkthrough-inventory.md#during-every-walkthrough)
under Verification.

1. `system-design.md`
   - Full system purpose, work-type taxonomy, global boundaries, source of
     truth model, and prototype lifecycle expectations.
2. `architecture/README.md`
   - Canonical machine-readable system model plus synchronized views for system
     context, operator surfaces, authorities, lifecycle, handoffs, runtime and
     release, and capability maturity.
3. `operation-workbench-contract.md`
   - Use the [read strategies and walkthrough checks](register-read-model.md)
     for source selection, coverage, first use and search performance.
   - Shared Operation Workbench engineering, visual, workflow, panel, Teras,
     and drift-control rules.
   - Defines the canonical projection adoption rule and points to the executable
     source-authority and freshness contract under `contracts/source-authority/`.
4. `source-structure-discipline.md`
   - Product-wide source ownership, module-boundary, naming, extraction,
     styling, and validation rules.
5. `authority-decision-contract.md`
   - Cross-cutting request, authority, receipt, expiry, and originating-domain
     rules for waiver and accepted-risk decisions.
6. `product-app-boundaries.md`
   - Product-app extraction boundaries for reusable tools currently hosted by
     Operation Workbench domains, including Context Board and Build Tree.
7. `durable-orchestration-standard.md`
   - General qualification, definition, lifecycle, run, ownership, security,
     versioning, and operator-surface rules for durable orchestration.
8. `orchestration-use-case-matrix.md`
   - Locked classification of current Operation Workbench workflows as
     synchronous, conditional, or durable candidates.
9. `orchestration-definitions/`
   - Versioned concrete definition contracts derived from qualified durable
     candidates. The first definition is `delivery.refinement.apply` v1.
10. `orchestration-boundary-contract.md`
   - Cross-domain definition, OOS request, run projection, receipt,
     run-control, and Temporal-adapter boundary rules.
11. `domain-contracts/`
   - Domain-owned contracts for Proposal, Repository, Delivery, Prototype,
     Portfolio, Model Operations, and Orchestration.
   - For Delivery source architecture specifically,
     `domain-contracts/delivery.md` is source-derived from the current
     Delivery code and Delivery-hosted product-app code. If older broad records
     conflict with it on Delivery structure, product-app ownership, or
     no-behavior cleanup rules, use the Delivery contract.
12. `surface-contracts/`
   - Cross-surface contracts for Console navigation, Lifecycle Transition
     Control, Environment Lifecycle, Runtime Readiness, and Agent Console.
   - Read `surface-contracts/console-navigation.md` before changing top-level
     Console entries or moving capability surfaces in or out of Console home.
13. `teras-contract.md`
   - Product-neutral shared UI primitive contract.
14. `baseline-candidate-review.md`
   - Consolidated Baseline Foundation scope, evidence, deferred-owner ledger, validation,
     and the explicit operator approval gate.
15. `implementation-audit.md`
   - Current source alignment, operation ownership, integration boundaries,
     executable controls, and deliberate prototype limits.
16. Product backlog and retained prototype-history records:
   - `brief.md`
   - `design-profile.md`
   - `backlog.md`
   - `decision-log.md`
   - `change-log.md`

## Customer Release Readiness

Before final release planning or independent-installation qualification, review
the open [provider onboarding requirement](backlog.md#before-customer-release-provider-onboarding).

Repository account selection, default destinations, visibility and recovery:
[Connected GitHub accounts](repository-account-routing.md).
Successful operation in the developer workspace does not close customer setup,
credential renewal or recovery qualification.

## Primary Console maintenance

- [Primary Console operation and maintenance](primary-console-maintenance.md) documents status interpretation, readable activity, bounded history and native interaction qualification.

## Live Integration Surfaces

- `source-editor-and-import.md`
  - Primary procedure for the shared bounded editor/diff and file/folder import
    in Prototype app/design and ordinary Delivery. Private saves and source
    acceptance/delivery are separate; operating qualification uses the exact
    Epic 1323 acceptance and commissioning evidence.

- `repository-owner-setup.md`
  - Staged Repository Intake entry for trusted owner controls, selected actual
    project validation, separate optional CI approval, non-source existing-owner
    checkout and original-request recovery. Exact composed acceptance is pending.

- `prototype-source-authoring.md`
  - Staged primary authoring procedure, shared ordinary-source authorization,
    exact draft inspection, source delivery and cold recovery. This extension
    still awaits exact composed acceptance and commissioning.

- `console-runtime-operability.md`
  - Central server configuration, non-secret capability projection,
    server-issued API correlation, bounded errors, and canonical owner-audit
    readback rules.
- `governance-activity-live-integration.md`
  - Bounded in-memory composition of canonical OOS workflow activity and WGCF
    governance history with owner evidence routes and explicit source posture.
- `proposal-live-integration.md`
  - OOS-backed Proposal projection and command behavior.
- `agent-console-live-integration.md`
  - Verified same-origin OOS session adapter, CGG context admission, governed
    profile binding, terminal evidence, and fail-closed session cleanup.
- `prototype-landing-live-integration.md`
  - Reviewed preparation, durable OOS lifecycle, human source review, merged
    Studio readback, and receipt-bound Landing projection.
- `prototype-maturity-live-integration.md`
  - Candidate and Baseline preparation, readiness, operator decision, human
    source review, and terminal maturity projection.
- `prototype-delivery-live-integration.md`
  - Exact source-packet application through OOS and receipt-bound Prototype
    graduation projection.
- `work-design-live-integration.md`
  - OOS-backed Delivery Work Design source projection, governed advice,
    canonical apply, reconciliation, and durable receipt readback.
- `delivery-execution-work-sessions.md`
  - OOS-backed Architecture Packet authoring and Execution Board work-session
    projection, operator decision, start, continue, retry, failure, custody,
    and receipt behavior.
- `delivery-change-control-live-integration.md`
  - OOS-backed in-flight Delivery projection, reviewed change commands,
    repository-custody routing, conflict handling, receipts, and rollback
    disposition.
- `delivery-closeout-live-integration.md`
  - OOS-backed Delivery readiness, complete evidence and impact review,
    terminal closeout command, durable outcome history, receipt, replay, and
    reconciliation behavior.
- `repository-custody-live-integration.md`
  - OOS-backed existing-repository custody linkage, exact provider identity,
    WGCF decision evidence, provider readback, replay, and terminal receipt.
- `repository-lifecycle-live-integration.md`
  - OOS-backed guarded custody transfer, provider archive/unarchive, workspace
    retirement/restore, replay, reversal evidence, receipts, and audit history.
- `product-publication-live-integration.md`
  - Exact owner-manifest publication intent, server-bound Console identity,
    OOS/WGCF readiness, replay, and terminal owner-receipt projection.
- `workspace-continuity-live-integration.md`
  - One canonical WGCF Registry, Intake, lifecycle, and readiness projection
    reconciled across Workspace Registry and Product Portfolio list/detail,
    with OOS retaining command and terminal-publication authority.
- `orchestration-and-environment-live-controls.md`
  - OOS-backed orchestration definitions, runs, controls, Platform-operation
    catalog, environment/release commands, destructive confirmation, retained
    recovery, and strict no-fixture live behavior.

Retired planning and audit records have been removed from the active record
set. If an implementation question is not answered by the files above, stop and
update the normalized contract rather than searching for older guidance.

The transfer provenance and approved baseline record live under
[`../graduation`](../graduation/).

## Resume Rule

After context compaction or restart, resume console work by reading this file,
then `system-design.md`, then `architecture/README.md`, then the specific domain
or surface contract being changed. For a walkthrough, resume from the
[inventory](walkthrough-inventory.md). Verify the revision before reusing
a pass or resuming an earlier experiment.

## Phase Discipline

Console work moves in explicit phases:

1. Normalize records and read order.
2. Confirm or update the relevant domain or surface contract.
3. Inspect current code against that contract.
4. Make the smallest implementation slice that follows the contract.
5. Validate the affected slice.
6. Report remaining percentage against the active full-plan phase and the next
   move.

Any visual, structural, workflow, persistence, source-of-truth, or primitive
change that is not already covered by the contract must be discussed before
implementation.

If a slice changes a cross-domain role, authority, lifecycle, handoff, trust
boundary, or implementation maturity, update
`architecture/system-model.yaml`, every affected registered architecture view,
and the detailed domain or surface contract in the same slice before calling
that work complete.

Repository onboarding, source setup, activation and use-gate procedure:
[Repository onboarding](repository-onboarding.md).
