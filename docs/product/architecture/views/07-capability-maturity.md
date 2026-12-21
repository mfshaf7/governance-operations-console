# Capability Maturity

Status: approved local-baseline target projection.

Source: [`system-model.yaml`](../system-model.yaml). Status values below are
orthogonal; a complete prototype UI does not prove backend or adapter support.

## Status Meaning

| Axis | Meaning |
| --- | --- |
| Design | Whether the target is observed, approved, proposed, or retired. |
| Console | Whether the operator surface is implemented, partial, prototype-only, not started, or retired. |
| Backend | Whether the required authority backend is implemented, partial, missing, unnecessary, or unverified. |
| Adapter | Whether the Console is connected, partial, prototype-local, missing, or unnecessary. |
| Phase | Whether work is valid pre-baseline, belongs to the baseline gate, or is routed after baseline approval. |

All capabilities and transitions in this view are `approved-target`.

## Console Capabilities

| Capability | Console | Backend | Adapter | Phase |
| --- | --- | --- | --- | --- |
| Console Shell | implemented | not-required | not-required | pre-baseline |
| Command Center Focus | implemented | partial | prototype-local | pre-baseline |
| Workspace Pulse | implemented | partial | prototype-local | pre-baseline |
| Governance Activity | implemented | partial | prototype-local | pre-baseline |
| Operator Account | implemented | missing | prototype-local | post-baseline |
| Agent Console And Runtime | implemented | connected | connected | PI-2026-04 |
| Runtime Readiness | implemented | implemented | connected | pre-baseline |
| Operation Workbench | implemented | not-required | not-required | pre-baseline |
| Proposal | implemented | implemented | connected | post-baseline |
| Repository | implemented | implemented | connected | dev-integration |
| Model Operations | implemented | implemented | implemented | post-baseline |
| Delivery | implemented | implemented | partial | post-baseline |
| Prototype | implemented | partial | partial | post-baseline |
| Product Portfolio | implemented | implemented | partial | post-baseline |
| Orchestration | implemented | implemented | partial | post-baseline |
| Lifecycle Transitions | implemented | partial | missing | post-baseline |
| Dev Integration | implemented | partial | connected | post-baseline |
| Governed Releases | implemented | partial | connected | post-baseline |
| Workspace Intake Classification | implemented | implemented | connected | post-baseline |
| Workspace Registry | implemented | implemented | connected | post-baseline |
| Workspace Active Inventory | implemented | implemented | connected | post-baseline |
| Teras | implemented | not-required | not-required | pre-baseline |
| Context Board | implemented | not-required | not-required | pre-baseline |
| Build Tree | implemented | not-required | not-required | pre-baseline |
| Control Board | implemented | not-required | not-required | pre-baseline |

## Cross-Boundary Transitions

| Transition | Console | Backend | Adapter | Phase |
| --- | --- | --- | --- | --- |
| Proposal to Delivery | implemented | implemented | connected | post-baseline |
| Proposal to Prototype | implemented | implemented | connected | post-baseline |
| Proposal Repository Gate | implemented | implemented | connected | post-baseline |
| Repository Request and Provisioning | implemented | implemented | connected | dev-integration |
| Prototype to Delivery | partial | implemented | partial | post-baseline |
| Delivery Owner Repo Catalog Link | implemented | implemented | connected | dev-integration |
| Repository to Workspace Intake | implemented | implemented-dev-integration | connected | dev-integration |
| Prototype to Workspace Intake | not-started | partial | missing | post-baseline |
| Delivery to Workspace Intake | implemented | implemented | connected | post-baseline |
| Workspace Intake to Active Inventory | implemented | implemented | connected | post-baseline |
| Active Product to Portfolio | implemented | implemented | connected | post-baseline |
| Existing Product Update to Portfolio | implemented | implemented | connected | post-baseline |
| Model Profile Request | not-started | missing | missing | post-baseline |
| Orchestration Definition Admission | partial | implemented | partial | post-baseline |
| Durable Orchestration Run | partial | implemented | partial | post-baseline |
| Dev Integration Profile Request | implemented | partial | connected | post-baseline |
| Governed Product Release | implemented | partial | connected | post-baseline |
| Governed Context to Agent | implemented | connected | connected | PI-2026-04 |

## Current Gaps By Class

### Pre-Baseline Design Corrections

- Keep all prototype-local actions and receipts visibly qualified.
- Finish architecture and content coherence required for baseline review.

### Post-Baseline Authority Work

- Bounded Prototype app/design authoring is source preparation in progress,
  not an activated capability. Preserve OOS-native request/control recovery,
  exact digest acceptance and distinct human PR review. The new native model
  purpose stays suspended until exact composed acceptance and commissioning;
  the real Console-only product journey remains outstanding.

- Add or extend OOS APIs for Delivery, Model, Orchestration, and remaining
  correlated transition workflows.
- Commission the implemented canonical Studio collection and exact packet
  discovery with cold Landing/Maturity/Closure progress, without synthesizing
  packet truth, preview proof, or local workflow evidence in the Console.
- Complete the remaining Repository and Prototype source-candidate handoffs
  into the implemented generic Workspace Intake adapter.
- Add Workspace Prototype Studio registry and graduation adapters.
- Commission the source-complete Registry/Portfolio continuity composition only
  after exact-revision Security acceptance and Platform activation.
- Add remaining Platform, Security, product-manifest, Delivery, and
  product-specific release projections.
- Activate the connected Agent Console path only after the exact Security gate
  and Platform operating proof.
- Add federated identity, session, RBAC, named authority, and access-request
  enforcement.

### Post-Baseline Console Adapters

- Replace structured fixtures with typed authority projections incrementally.
- Replace prototype-local command runtimes only when the corresponding backend
  contract is admitted.
- Preserve current visual and workflow contracts while swapping data sources.
- Reconcile every write through source version, idempotency, correlation, and
  authority-owned receipts.

## Baseline Interpretation

Baseline approval confirms that the target architecture, operator behavior,
structured fixtures, and implementation boundaries are coherent enough to
decompose into owner-repo work. It does not assert that missing backends,
adapters, identity, stage, production, or durable orchestration are already
live.

[Repository register and onboarding](../../repository-onboarding.md#how-the-register-checks-a-page) shows the current checks. A connected adapter describes implemented routing. Installed acceptance is recorded in the [walkthrough inventory](../../walkthrough-inventory.md#repository-control).
