# Handoff And Transition Map

Status: approved local-baseline target projection.

Source: [`system-model.yaml`](../system-model.yaml). Every row below maps to one
transition id in that model.

## Standard Transition Protocol

```mermaid
sequenceDiagram
  actor Operator
  participant Source as Source domain
  participant WGCF as Validation authority
  participant Target as Target admission owner
  participant OOS as Workflow execution
  participant Authority as Mutation authority
  participant Console as Console projection

  Operator->>Source: Confirm intent
  Source->>Source: Freeze source id + version
  Source->>WGCF: Versioned packet + actor + idempotency
  WGCF-->>Source: Validation result
  Source->>Target: Request target admission
  Target-->>Source: Admission decision
  Source->>OOS: Authorized command
  OOS->>Authority: Execute bounded mutation
  Authority-->>OOS: Result + authority receipt
  OOS-->>Source: Correlated final receipt
  Source-->>Console: Refreshed read model
```

A transition may stop after validation, admission, or rejection. Only an
authority-owned result and reconciled receipt permit the Console to project
application or completion.

## Domain Handoffs

| Transition | Trigger and target completion | Console | Backend | Adapter |
| --- | --- | --- | --- | --- |
| Proposal to Delivery | An accepted route prepares a versioned packet. The Delivery-owned ingress receipt creates an Intake source. Proposal stays accepted until downstream closeout. | implemented | implemented | connected |
| Proposal to Prototype | An accepted route with resolved custody applies through the reviewed Studio source change. The target receipt links the exploring record and makes Landing available. | implemented | implemented | connected |
| Proposal Repository Gate | Repository Control creates or attaches the repository for the accepted request. OOS verifies the matching custody receipt and repository readiness, then records the confirmation and returns to Handoff. | implemented | implemented | connected |
| Repository Request and Provisioning | Operator or upstream domain requests durable source; physical repository, ownership, README, and AGENTS evidence reconcile without implying workspace classification. | implemented | implemented | connected |
| Prototype to Delivery | Baseline-approved Prototype supplies an exact packet; OOS creates or reuses the Delivery Epic and its durable receipt marks graduation, while Delivery Intake continues the admitted work. | partial | implemented | partial |
| Delivery Owner Repo Catalog Link | Active Delivery needs an active workspace repo as `Owner Repo`; Repository routes the exact record, OOS prepares or verifies WGCF readiness, and catalog add, link, sync, and work-item update reconcile. | implemented | implemented | connected |
| Repository to Workspace Intake | [Repository register and onboarding](../../repository-onboarding.md#how-the-register-checks-a-page) passes the verified repository ID to Registry. Registry checks the original creation or link. Approval still requires separate activation. | implemented | implemented-dev-integration | connected |
| Prototype to Workspace Intake | Prototype establishes a new durable repo, product, or component boundary; the originating workflow submits a generic entrant packet. | not-started | partial | missing |
| Delivery to Workspace Intake | Delivery discovers a new durable repo, product, or component boundary; the originating workflow submits a generic entrant packet. | implemented | implemented | connected |
| Workspace Intake to Active Inventory | An admitted entrant satisfies type-specific requirements; one governed change removes it from intake and adds it to exactly one active inventory contract. | implemented | implemented | connected |
| Active Product to Portfolio | An active `products.yaml` identity appears once in canonical Portfolio Products continuity; publication still requires a product-owner packet and operating evidence before a policy-permitted listing exists. | implemented | implemented | connected |
| Existing Product Update to Portfolio | Registry lifecycle and non-terminal readiness changes update the same canonical Products identity; release or listing changes still require their owning evidence and workflow. | implemented | implemented | connected |

## Workspace Intake Split

```mermaid
flowchart LR
  Candidate["Originating workflow<br/>generic entrant packet"]
  Classification["Workspace Intake classification"]
  Register["intake-register.yaml"]
  Promotion["Active inventory promotion"]
  Inventory["repos.yaml / products.yaml / components.yaml"]

  Candidate --> Classification
  Classification -->|out-of-scope / proposed / admitted| Register
  Register -->|admitted + type-specific readiness| Promotion
  Promotion -->|remove intake + add one active record| Inventory
```

Classification and promotion are separate workflows and receipts. A
classification receipt cannot satisfy an active-inventory requirement.

## Operational Handoffs

| Transition | Trigger and target completion | Console | Backend | Adapter |
| --- | --- | --- | --- | --- |
| Model Profile Request | Operator requests creation or lifecycle change; source-backed registry, access, OOS, and Security evidence reconcile. | not-started | missing | missing |
| Orchestration Definition Admission | Reviewed executable source is ready; OOS exposes one immutable active definition version. | partial | implemented | partial |
| Durable Orchestration Run | Approved domain command matches an active definition; a durable adapter returns a reconciled final receipt. | partial | implemented | partial |
| Dev Integration Profile Request | Component needs a fast integration lane; admitted active profile and owner commands exist without implying stage. | implemented | partial | connected |
| Governed Product Release | Product descriptor permits an operation; Platform and product projections reconcile with an immutable receipt. | implemented | partial | connected |
| Governed Context to Agent | Context candidate is admitted; Agent Console receives only a model-safe answer plus CGG, gateway-audit, and OOS receipt references. | implemented | connected | connected |

## Ownership Pattern

| Concern | Default owner |
| --- | --- |
| Source packet and correction | Source domain authority |
| Policy and readiness evaluation | WGCF or the named governing authority |
| Target admission | Target domain authority |
| Workflow correlation and bounded retry | OOS, except CGG-owned context admission |
| Canonical mutation | Authority named by the target record |
| Final receipt | Execution or target authority named in the transition |
| Operator projection | Console read model, derived from the above |

Lifecycle Transitions projects these stages across domains. It does not choose
the route, grant approval, execute the mutation, or own the canonical receipt.

## Implementation Rule

- `approved-target` records the intended architecture.
- `prototype-only` means the interaction is testable against structured local
  fixtures and receipts only.
- `missing` backend or adapter status keeps the live action unavailable.
- Post-baseline implementation is split by authority and adapter ownership; it
  is not landed as one Console-owned cross-repo patch.
