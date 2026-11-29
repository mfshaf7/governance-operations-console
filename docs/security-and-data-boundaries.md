# Security And Data Boundaries

## Current Posture

The approved Console source baseline is graduated. Proposal, the bounded
Prototype-to-Delivery application, and Delivery Work Design, Refinement,
Catalog, Execution work sessions, and in-flight Delivery change control are
separately governed external-system adapters: the browser calls same-origin
Console routes and the server-side adapters authenticate to OOS. These source
changes do not themselves grant deployment or security acceptance. Repository
existing-source custody linkage and new-source provisioning follow the same
server-only OOS boundary. Agent Console now follows that boundary for OOS-owned
sessions and invocations, CGG model-safe projection, and governed model access;
routine activation remains blocked by Security ART #1248.

Product Publication follows the same server-only OOS boundary. The Console
accepts only authority-snapshot records carrying an exact owner repo, manifest
path, source revision, manifest revision, manifest digest, request identity,
version, posture, and prior-receipt binding. The verified Platform session and
server configuration supply operator attribution, Workspace Governance
revision, Security decision, and OOS caller credentials; none is accepted from
the browser. OOS and WGCF remain the workflow and readiness authorities. The
Console recomputes the terminal receipt digest and rejects synthetic sources,
stale or conflicting versions, mismatched authority or manifest evidence,
cross-product results, and any cross-boundary grant. Source completion does not
activate a new audience posture. Security `#1257` and Platform `#1258`
commissioned the internal-only path. Broader audience postures remain inactive
until Security `#1262`, OOS source activation `#1263`, and Platform
commissioning `#1264` complete in order. The Console displays the exact
posture, audience, listing scope, access class, and owner-manifest evidence but
does not treat any of them as product-access authority.

Execution Technical Plan guidance uses the existing Technical Plan Advisor
routing and context admission. Explicit requests submit the selected work, its
recorded planning placement and direct dependencies, and any saved finalized
brief note through a read-only advisor scope. A starter response contains
bounded draft text. The Console assigns the work scope from the current
Delivery record and saves editable content under the existing caller-bound
Technical Plan draft. Validation, human approval, and recording retain their
existing authority checks.

The current security evidence is:

- [Security review checklist](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/security-review-checklist.md)
- [Refinement and Catalog dev-integration boundary review](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-08-26-refinement-catalog-dev-integration-boundary.md)
- [Repository provisioning authority review](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-08-29-repository-provisioning-authority.md)
- [Repository lifecycle authority review](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-08-30-repository-lifecycle-authority.md)
- [Governance Operations Console source-graduation security delta](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-07-31-governance-operations-console-source-graduation.md)
- [Governance Operations Console owner-repository admission review](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-07-31-governance-operations-console-owner-repository-admission.md)
- [Governance Operations Console baseline security delta](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-07-30-governance-operations-console-baseline-security-delta.md)
- [Workspace Prototype Studio incubation security baseline](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-05-06-workspace-prototype-studio-product-incubation-baseline.md)
- [Workspace Prototype Studio security architecture](https://github.com/mfshaf7/security-architecture/blob/main/docs/architecture/components/workspace-prototype-studio/README.md)

The Console identity source exception is bounded to a private, non-secret
Platform session projection read by the Console server. Canonical mutation
routes require the exact current projection, the `Operator` role, `Workspace
owner` named authority, and an exact configured-operator match before an OOS
adapter can run. Accepted requests carry only non-secret attribution and a
server-generated correlation identifier. Missing, malformed, non-private,
stale, expired, unavailable, or conflicting identity fails closed. The browser
cannot submit Console/OOS authority credentials, identity claims, roles, named
authority, source references, or trusted correlation headers. The separately
bounded API-provider key entry below is explicit transient ingress, never
Console authentication or caller authority. This source implementation does
not grant normal activation; Security Architecture review under ART #1181
remains required.

Orchestration and Environment Lifecycle now use same-origin Console routes over
the authenticated OOS boundary. The browser supplies only a bounded selected
capability or run-control intent and a generated retry identity. The server
re-reads current capability truth, binds the configured operator, constructs
the canonical digest and exact approval, and sends server-held OOS
credentials. Strict response validation rejects unknown fields, identity
mismatches, malformed nested state, incomplete terminal receipts, and
contradictory owner bindings. Configured failure preserves readable retained
records as unavailable or stale, disables mutation, and never falls back to
fixtures. The Console has no direct Platform or Temporal credential and no
direct shell, Kubernetes, Argo, GitHub, WGCF, or owner-service mutation path.
Platform composition and the later exact-revision Security gate remain
required before this source can claim operating activation.

## Authority Boundaries

- Workspace Governance owns classification and cross-repo contract truth.
- Operator Orchestration Service owns shared workflow APIs and adapters.
- Platform Engineering owns runtime integration, deployment, and release.
- Security Architecture owns trust-boundary review and security acceptance.
- This repository owns durable product source after the recorded graduation
  completes.

The Console may project evidence from those authorities. It must not replace
them or imply that a local UI state is an authority decision.

Model Operations is a same-origin, server-only composition over three distinct
owners. OOS owns request and review state, Platform Engineering owns profile
source, lifecycle application, and merged readback, and Security Architecture
owns acceptance and exception decisions. The browser may submit a bounded
create intent or an explicitly reviewed native operator action. It cannot
select a provider/model, supply caller authority or credentials, write Platform
artifacts, impersonate the distinct Platform fulfiller, automatically approve a
request or assert completion. OOS permits the same bound operator to submit
and explicitly review its caller-owned request; that caller cannot fulfill it.
These review controls are staged under Epic 1332 and need final exact composed
Security acceptance and commissioning before live qualification. The Console
re-reads every OOS item through the canonical source
envelope and accepts Platform evidence only from regular, same-owner `0600`
files whose digests and cross-artifact bindings reconcile. Partial
configuration, stale or conflicting OOS evidence, unsafe files, incomplete
fulfillment or owner failure never falls back to fixtures. Current registry
availability requires its own accepted source, not a previous transaction.
Historical fulfillment uses only the selected request's private bounded bundle
from a trusted directory and hashed request filename. A browser or receipt URI
never selects a local path. Unsafe, missing or mismatched history is unavailable
for that request; another transaction cannot replace it. The operating
projection requires its exact approved OOS request, original Platform lifecycle
receipt and merged readback with its own source snapshot. A later registry
cannot rewrite that historical truth. Neither projection grants Console
profile mutation or runtime activation authority.

Agent Console is a same-origin, server-only OOS adapter. The browser may send
only a generated session nonce, an invocation nonce, the current Focus or
Workspace mode, the visible bounded candidate, and a manually entered prompt.
The verified Console session, named authority, operator binding, OOS caller
credential, candidate digest, and canonical OOS request are constructed or
validated server-side. A response is accepted only when OOS preserves the
exact caller/operator/session/agent/mode/invocation binding and returns a
terminal CGG projection receipt and artifact digest, the exact
`agent-console-assistant-v1` profile, a gateway audit reference, and an OOS
receipt. Missing, stale, malformed, conflicting, unauthorized, failed, or
incomplete evidence fails closed. Reset and mode change close the exact current
OOS revision before rotating the browser nonce. The direct Ollama adapter is
removed; the Console has no CGG, gateway, or provider credential and no direct
provider fallback. Manual interaction does not construct an Agent Action or
grant mutation authority. Activation remains blocked until
`gate:agent-console-operating-acceptance` under ART #1248 and the Platform #1246
commissioning proof accept the exact composition.

Delivery Home's inline advisor reuses that same Agent controller and same-origin
adapter. Its dedicated browser session submits only an explicitly requested,
bounded current Delivery overview. Fixture records, expired observations, source
bytes, private drafts and raw logs are excluded. It adds no credentials, provider
adapter, automated request or owner command. Presentation tests with synthetic
responses do not replace exact-composition operating acceptance.

Governance Activity is a server-only read composition over the OOS workflow
activity and WGCF governance-history projections. Each owner uses a distinct
runtime credential. Reads are bounded, payloads are contract-validated, and
identity conflicts fail closed. The browser receives only normalized events,
source posture, and owner evidence routes. Configured failure never falls back
to fixture events, and export excludes owner endpoints, credentials, raw
payloads, and private diagnostics. The Console stores no audit ledger and does
not treat WGCF history as approval authority.

Canonical live projection trust is bounded by the product-owned machine
contract in `contracts/source-authority/`. A Console adapter must verify the
expected authority, source and record identity, source revision, event ordering,
freshness interval, and any displayed durable receipt before treating a
projection as current. Missing, unavailable, stale, replayed, conflicting, or
malformed source evidence fails closed. The contract grants no backend,
deployment, mutation, or activation authority by itself.

Admitted live GET adapters request only the versioned Console source-projection
media type. A configured live adapter rejects legacy unwrapped JSON and never
recovers by reading fixture truth. The accepted projection tracker retains a
bounded process-local ordering checkpoint to reject older sequences and
conflicting payloads at one sequence; durable ordering authority remains OOS or
the named source owner. Disconnected fixture preview remains a separate,
explicit unconfigured mode.

## Graduated Baseline Boundary

The transferred baseline remains limited to:

- loopback local preview
- read-only local host telemetry
- synthetic or fixture-backed operational records
- prototype-local workflow state and receipts
- synthetic, unauthenticated operator identity
- manual, suggestion-only local Ollama interaction with synthetic context

The Proposal exception to that baseline is bounded to OOS list, capture,
projection, command, history, Delivery application, and Proposal-to-Prototype
target-application routes. OOS credentials and configured operator attribution
are server-only. For Prototype application the browser supplies only the
current Proposal source binding and an explicit action. The Console server
re-reads canonical Proposal and Studio preparation, constructs the immutable
caller/session/execution/replay binding, and rejects unresolved repository
custody before mutation. Only OOS-verified human merge, Studio receipt, and
canonical Proposal acknowledgement may project success. Configured OOS failure
or malformed partial evidence disables the action and never falls back to a
synthetic receipt. The source remains inactive pending exact-revision Security
ART `#1235` and Platform commissioning ART `#1236`.

The Prototype exception covers three separate OOS boundaries. Prototype Landing
accepts the reviewed operator draft, re-reads exact Studio preparation on the
server, and constructs the canonical digest-bound command without exposing OOS
credentials or caller authority to the browser. Only a human-reviewed merge,
merged Studio readback, and terminal receipt may project `landed`; configured
failure never falls back to local success. Prototype Maturity applies the same
server-only and terminal-evidence boundary to Candidate and Baseline decisions;
only merged Studio readback may change lifecycle, while block and closeout
receipts preserve source state. The Prototype Delivery boundary may
submit an exact source-authoritative packet and project only its validated OOS
application result and durable receipt. The Console does not create that
Delivery packet, and neither boundary calls OpenProject, WGCF, or the source
provider directly. Disconnected fixture behavior remains explicitly local and
cannot claim source mutation or live Delivery application.

Prototype Preview Runtime is a separate server-only Workspace Prototype Studio
owner boundary. When all three owner values are configured, the Console invokes
only Studio's fixed preview command at the exact reviewed source revision; the
browser may submit only a bounded lifecycle intent with the source, profile,
runtime-state, and instance binding it reviewed. The Console accepts only
loopback, no-network, no-mutation, mock-or-synthetic owner projections and
digest-valid receipts and proof. Partial configuration, stale state, malformed
owner output, or owner failure disables the live action and never falls back to
a prototype-local success. This boundary grants no Platform, public-exposure,
or Security acceptance; exact-revision operating evidence remains gated by
Security ART `#1239`.

The Delivery Work Design exception is bounded to canonical source projection,
governed context and tree advice, canonical apply, reconciliation, and durable
receipt readback through OOS. OOS credentials and configured operator
attribution remain server-only. The model supplies advice only; it cannot apply
the draft. A configured OOS failure blocks canonical advice and apply and never
falls back to fixture behavior. A valid apply receipt is recorded in the
current Console session without fabricating a fixture Refinement package as
canonical backend state.

The Delivery Refinement exception is bounded to canonical packet and run
projection, admitted metadata advice, exact reviewed apply, durable event
polling, canonical readback, and receipt projection through OOS. The model
cannot apply metadata. Configured failure locks advice and apply without local
fallback, and only a completed run with a validated receipt reports success.

The Delivery Catalog exception is bounded to canonical group, item, and value
projection plus reviewed add, edit, and retire mutations through OOS. Owner
Repository linking requires an exact WGCF readiness reference. The Console
reuses the reference already exposed through canonical Catalog truth or asks
OOS to prepare one for the exact active Repository identity before mutation.
OOS resolves current Workspace Governance authority, invokes WGCF, verifies
the returned identity, and remains the only Catalog mutation authority. The
Console does not call WGCF, OpenProject, or the privileged Catalog adapter
directly and does not synthesize missing readiness.

The Delivery Execution work-session source exception is bounded to same-origin
read, start, continue, merge, and close adapters over OOS-owned session state.
The browser
cannot choose caller credentials or operator authority, read Git, call
OpenProject, choose a source path or executor, derive progress or completion,
fabricate a receipt, bypass a human gate, or infer merge and closeout readiness.
The Console server rebuilds an accepted Landing Unit
decision from the caller-bound OOS draft and bounded operator fields. Configured
failure remains unavailable and never records a prototype-local success.
Merge and close are enabled only for the exact OOS-projected actions and session
revision. The selected work item remains only a session alias: OOS derives the
whole Landing Unit closeout scope from the finalized Review Packet, and partial
completion retains the session. Terminal cleanup remains OOS-owned,
receipt-backed, and unavailable until the complete covered scope is closed.
Mutable `dev-integration` activation remains denied until Security Architecture
binds the exact merged Console and OOS heads and accepts the admitted executor
and composed proof.

Architecture Packet authoring is a separate bounded transition on the same
Delivery surface. The browser submits only editable scope, exact repository
revisions, architecture design, conformance design, and decision intent through
same-origin routes. The Console server supplies the configured caller and
accountable operator; OOS captures fresh ART truth, derives authority-bearing
fields, validates the canonical schema-v6 contract, and remains the workflow
authority. WGCF remains the only durable custody authority. The browser cannot
submit operator identity, canonical timestamps, fingerprints, digests, custody,
or ART projection evidence. Validation, operator approval, and persistence are
separate visible steps; changed input invalidates the reviewed candidate.
Configured failure, stale or contradictory topology, incomplete ownership,
evidence, gates, or decision input, and failed custody stay blocked without
fixture fallback or Console-local success.

The Delivery in-flight change exception is bounded to same-origin canonical
projection and reviewed command routes over OOS-owned change control. Caller
credentials, accountable operator construction, and accepted-command records
remain server-side. The browser may submit only a bounded operation, expected
source revision, replay-safe command identity, and acceptance note. OOS retains
mutation semantics, OpenProject access, replay, receipts, rollback disposition,
and exact next actions. Repository creation remains in Repository operation and
Owner Repo value admission remains in Delivery Catalog. Configured read or
write failure, stale revision, rejection, partial failure, or malformed truth
must stop the action and must never become a prototype-local success.

The Delivery closeout exception is bounded to same-origin readiness,
package-scoped outcome history, and reviewed terminal command routes over the
OOS-owned closeout contract. The browser supplies only the bounded evidence and
impact operation, expected source revision, replay-safe command identity, and
acceptance note. Caller credentials, accountable operator construction,
accepted intent, OpenProject mutation, replay, durable outcome events,
receipts, partial-failure disposition, and exact next action remain outside the
browser. A configured read or write failure, stale source, rejection,
reconciliation state, partial failure, or malformed result must stay explicit
and must never fall back to a local closeout receipt.

The Workspace Intake exception begins only from a typed source candidate. The
browser may select a classification and confirm the reviewed preparation, but
it cannot supply caller identity, service credentials, authority revision,
canonical digest, request/decision digest, or provider mutation. The Console
server re-reads preparation before constructing the v2 command and rejects a
stale review. OOS owns durable execution, WGCF evaluation, source review,
readback, and receipts. Provider merge remains a human review action. Missing
configuration, malformed evidence, conflict, rejection, or dependency failure
stays unavailable and never falls back to fixture mutation. The source adapter
is reviewed under ART `#1209`; live activation remains blocked pending Security
`#1216`, Platform composition `#1217`, and composed operating proof `#1210`.

The Workspace Registry exception is bounded to a same-origin canonical list
projection plus reviewed active-inventory promotion and lifecycle control
through OOS. The browser cannot read Workspace Governance files, choose caller
identity, hold service credentials, construct the canonical command, mutate
history, or merge provider review. The Console server re-reads Registry and
action-specific preparation state before submission and rejects stale
authority, candidate, record digest, version, posture, or expected-state
evidence. Lifecycle update, suspension, restoration, and retirement preserve
identity; restoration binds the latest canonical lifecycle event and no action
performs hard deletion. Promotion success requires merged-authority readback
and its validated receipt. Lifecycle success requires merged human-reviewed
source, matching readback and merged state, its review-branch receipt, and an
immutable canonical history event. Fixture mode remains visibly read-only.
The source adapter is reviewed under ART `#1209`. Runtime activation remains
separately gated by admitted OOS, Workspace Governance provider identity,
Security `#1216`, Platform composition `#1217`, and composed operating proof
`#1210`; this source change grants none of those authorities.

The Repository authority exception is bounded to `link-existing`,
`provision-new`, and the five-action repository lifecycle workflow. The
browser submits reviewed operator fields only to
same-origin Console routes. The Console server adds caller identity, operator
attribution, current policy reference, approval reference, and the
action-specific provider credential-binding reference before calling OOS. OOS
owns WGCF evaluation, provider interaction and readback, recovery, idempotency,
and the terminal receipt. Provider credentials, GitHub App tokens, policy
authority, and provider calls never enter browser code or operator fields.

For lifecycle actions, the Console server re-reads OOS audit state and may
initialize a first action only from an exact successful OOS custody result.
Transfer requires source and target acceptance artifacts. Provider archive and
unarchive require the governed provider credential binding. Workspace retire
and restore do not mutate the provider repository, and reversal actions bind
the exact receipt being reversed. Hard delete and downstream auto-mutation are
outside the Console contract. OOS remains the only lifecycle execution and
audit authority; fixture records cannot initialize or complete live actions.

The Console rejects missing authority, invalid identity, stale or mismatched
artifacts, mismatched provisioning settings, and OOS failure without calling
GitHub or WGCF directly and without fixture fallback. Successful provisioning
means only that the exact repository exists under the reviewed provider
settings and is ready for Repository onboarding. Workspace Intake, active
inventory, Delivery Catalog linkage, product admission, and completed
onboarding remain separate authority-owned actions. Normal live activation
remains gated by accepted Security Architecture operating evidence.

Governed Console runtime configuration is resolved only through the shared
server configuration boundary. The non-secret capability projection may expose
capability state and stable reason codes, but it must not expose endpoints,
paths, principals, credentials, or artifact-reference values. Partial live
configuration fails closed.

Every same-origin Console API request receives a fresh server-issued
correlation identity. Authorized mutations propagate that identity to OOS and
return it on success or failure. Correlation grants no authority. Unexpected
owner failures are reduced to a bounded public error; private owner diagnostics
remain server-side. Canonical audit truth remains the validated owner receipt,
event, or readback. The Console must not create a second durable audit ledger
or promote prototype-local activity into canonical evidence.

The Runtime Readiness observation exception is read-only and bounded to a
private `0600`, same-owner Platform projection. The Console server validates
the `platform-engineering` authority, `dev-integration` lane, validity window,
component and replica shape, capability posture, and recovery ownership. The
browser receives no projection path, Kubernetes source reference, recovery
path, credential, or collector diagnostic. Configured missing, malformed,
stale, contradictory, or unavailable evidence fails closed and remains
distinct from local host telemetry and Security activation approval.

The source manifest is
[`graduation/source-manifest.json`](graduation/source-manifest.json). The
baseline security findings remain expansion gates until separately reviewed
live-integration work resolves them.

## Public Repository Boundary

The staged shared Platform source-authorization adapter explicitly dispatches
the separately marked `trusted-owner-bootstrap` purpose. Only the real proposed
repository and retained OOS request are browser selectors. OOS derives the
canonical custody, Intake version/digest, source coordinates, finite template
paths and plan. Optional workflow writing requires its distinct explicit
approval and exact changed workflow path. The Console verifies marked receipt
digests and exact permissions; ordinary Delivery/Prototype parsers still reject
bootstrap. Neither this adapter nor its approval panel grants source-owner
admission, model writing, runtime authority or operating activation. The staged
Repository Intake entry uses server-derived operator decisions and separate CI
approval, current source envelopes, bounded inert drafts and original-command
recovery. Exact-source Security acceptance and composed browser/recovery proof remain
required.

The canonical primary Prototype and Delivery collection adapters use the same
server-only OOS and negotiated source-envelope boundary. Owner records and
caller-owned workflow progress reconstruct cold UI state; stale local overlays
cannot change canonical lifecycle. The staged Epic 1323 source editor extends
ordinary Delivery and Prototype app/design with caller-bound bounded source
text reads and private manual/imported draft saves. Every private source route
uses the verified Console session and server-only authenticated OOS adapter.
The browser supplies closed text operations, expected revision/digest and a
stable save identity, never repository/caller/credential authority. Original
model evidence does not attest operator-amended bytes. Current owner readback
and exact-digest inspection precede separate acceptance and Gary delivery.
Local buffers are memory-only, imported source remains inert, and neither the
editor nor importer adds text to Agent context or invokes a model. OOS retains
scope, private history, source execution and receipt authority. Unknown or
conflicting outcomes preserve local edits and use original-command recovery.
Prototype history references retain their closed request-bound digest object;
Delivery retains its artifact-name string. Console validates those native forms
without dereferencing history or treating its artifact hash as the prior
change-set hash. The original model evidence remains separate from amended bytes.
Trusted owner preparations remain inspect-only. This source extension does not
activate the editor, source realization or
expand provider installation scope. Commissioning requires the existing bounded
source-realization review and exact-composition Security decision.

Allowed content includes public product source, synthetic fixtures, contracts,
tests, architecture records, and operator documentation.

Do not commit:

- credentials, tokens, private keys, cookies, or session material
- real operator, client, or workspace data
- private endpoint or host inventory
- operator-local absolute paths or machine-specific instructions
- `.env` files, dependency trees, build output, logs, temporary files, or
  runtime state

## Security Triggers

Require a fresh Security Architecture review when a change introduces or
materially changes:

- authentication, authorization, identity, or session handling
- secrets or credential delivery
- real data or external-system access
- mutable backend actions or privileged host control
- AI-enabled action paths
- runtime exposure, ingress, deployment, or release behavior


## Configurable runtime model settings

Epic 1313 stages an operator configuration adapter within Model Operations.
Verified sessions guard reads and writes, including private native device
challenges. Browser inputs contain bounded request intent and revision controls;
caller identity, roles, upstream addresses and credentials come from the server.
The server checks exact owner command/actor/receipt digests and accepted
historical configuration readback. Unknown completion resumes the original
request and cannot trigger a replacement model invocation. Only a non-authoritative
request reference may be retained for page reload; provider tokens, challenges
and workflow outcomes are not stored as browser authority. Platform owns model
verification, backend permissions, credential custody and invocation. The
Console extension remains uncommissioned until the accepted actual-source
Security and Platform sequence completes.

Agent Workspace context extends the existing read-only candidate path with a
bounded composition of already validated same-origin owner reads. It exposes
explicit per-source coverage and expiry, never substitutes preview fixtures for
live facts, and preserves the independent server mode/scope checks and eight-entry
limits. The presentation can enter explicitly supported native workspace dialogs;
nested authority dialogs retain their focus and approval boundary. This grants
no new tool, source-authoring or mutation permission. Exact-source acceptance
continues through the existing configurable-AI-routing Security decision and
complete-runtime commissioning path.

## Experimental API-provider key entry

Epic1363 extends the existing authenticated Models & routing path, without a new
caller, secret store or authority. The browser submits a user-entered provider
key only through the dedicated same-origin connection-credentials route. Its
server adapter rejects redirects, limits input and response size, uses the
configured operator and verifies the secret-free command and receipt hashes.
OOS forwards this ingress once to Platform/Vault; the generic queued model
request journal, advisors and saved-work data never receive the key. Inputs
clear on submission, close, selection change and page exit.

Recovery stores only the original closed metadata command, excluding key
material. Pending owner references also survive loss of browser state. Check
and reconcile read the original owner effect. Explicit disconnect clears the
stored key and fences uncertain prior writes; it does not revoke the vendor
account's key. Removal is blocked while registered models still refer to the
connection. Settings history never restores credentials or retired identities.

Claude, DeepSeek and GLM/Z.AI Standard API retain Experimental qualification
independently of health, authentication or one successful verification. No
eligible real accounts were available for this qualification. Controlled
protocol/UI tests do not establish vendor entitlement or real-account readiness.
Security1371 must accept exact composed source before Platform1381 activation.


## AI activity read projection

Recent AI activity reads a fixed, bounded OOS endpoint using the existing
server-held caller and operator configuration. Browser requests may supply only
a bounded opaque continuation. OOS enforces caller-specific identity and the
configured operator before reads/cache access or native advice recording.
Closed metadata and retained evidence references are projected without prompt,
response, draft, credential or error-message bodies. Replay identity includes
new optional task metadata. Missing legacy metadata remains absent.

History controls perform no model invocation or canonical mutation. Record
navigation uses existing closed workspace intents; references are inert data,
never arbitrary URLs or commands. Native Work Design/Refinement keep their own
model routing and original evidence. Restart-interrupted outcomes remain
unconfirmed. Live read failure cannot select disconnected preview examples.
The source-scoped review is [AI activity read scope](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-10-31-console-ai-activity-read-scope.md);
exact release acceptance and commissioning remain separate from local source
and synthetic protocol/browser conformance.


### Staged product publication preparation

The product-based preparation GET retains the existing verified Console session
and accountable operator authorization. OOS authenticates caller/operator and
keeps current receipts and bounded recent requests caller-owned. WGCF uses only
current registered product ownership and existing trusted committed source mounts;
the browser supplies no repository path, revision or digest. Prepared references
expire quickly and carry no readiness or publication authority. Final submission
retains native source, current-version, Security, readiness and explicit approval
checks. Journal/source failure never becomes inferred initial state. Source-only
changes await exact-source delta review and commissioning before live acceptance.
Explicit disconnected design samples cannot submit, recover owner requests or
return a successful publication receipt.

## Repository verification maturity

The existing source-review workflow supports later verification-only changes
for exact current active source-only owners. It does not grant ordinary source
authority to Proposed owners or bypass provider identity, human review,
application acceptance or release gates. The Console reads the current owner
profile first and preserves source, runtime and security checks; it cannot
mutate the profile directly or obtain workflow-write rights for this operation.
Manual instructions, automated plans and source-control success never count as
passed application results. Public synthetic main-source qualification stays
explicit. The [verification maturity delta](https://github.com/mfshaf7/security-architecture/blob/main/docs/reviews/components/2026-11-03-repository-verification-maturity.md)
owns this change review; exact composed runtime acceptance remains separate.

## Source editor runtime preview extension (unpublished)

The optional embedded preview reads the existing source owner's runtime.
A project-owned profile must opt into the current exact loopback Console
origin before framing is offered. Studio remains default-deny; Console does
not proxy app HTML, inherit app credentials or run draft contents. Native
loopback app frames are cross-origin, sandboxed without forms, popups or top
navigation, with no-referrer and denied camera/microphone/location/clipboard
permissions. Existing app network and server-mutation restrictions remain.
The running source revision/digest is separate from private draft identity.

The choice travels through the reviewed owner profile preparation intent,
not a chat action or direct runtime policy mutation. Source approval, Gary
application/publication and runtime reconciliation remain separate.
The Studio incubation baseline remains context, not acceptance of this new
ancestor opt-in. Fresh composed Security delta review and normal Platform
acceptance are required before this unpublished extension is commissioned.
Isolated native HTTP/browser tests do not qualify a production integration.


The package-scoped Technical Plan Advisor extends the existing inert draft-advice
boundary. `execution-architecture` reuses the Agent Console permission/model
route, CGG admission and native reply envelope; it has no approval or execution
tools. Its only editable value is the selected local plan section. Source-revision
sections are read-only; scope, human decision rationale, identity, custody and
canonical writes are excluded. Available canonical work narratives must match
the selected package and exact tree root before they enter context. Saved diagram
contents/core nodes and unprovided references are identified separately. The UI
rejects stale replies and unsafe local JSON, preserves manual input/undo, and
requires independent human review and existing owner validation for recording.
SVG diagrams derive from escaped recorded data, without arbitrary HTML or script
execution. Isolated test replies are never installed as live owner fallbacks.

Catalog maintenance preserves the reviewed revision and complete accepted
request for same-session retry. The Console readiness-preparation adapter uses
the existing authenticated OOS repository-readiness operation; no browser
credentials, new provider authority or approval bypass is introduced. Applied
canonical receipts survive failed list reads, and new changes remain blocked
while Catalog freshness is unavailable. Owner receipt replay cannot authorize a
new stale write. Native qualification follows coordinated source publication;
disconnected browser proofs do not claim live operating acceptance.

### Source-bound project runtime management

The Prototype and Delivery source workspaces use the existing verified Console
session and the server-held Broker caller binding. Only fixed, bounded project
settings, instance pages, controls, original operation reads and selected logs
are available. The Broker derives project custody from the current source
workspace, checks access again for selected rows, and calls Platform through
its admitted server-only channel. The browser supplies no host, provider
credential, repository permission or destination.

Stop and Resume use the reviewed current instance revision. Reset accepts only
explicit confirmation of the exact stopped data revision. Cancel sends no
mutation. A retained browser command uses the same identifier and parameters
when its original result is checked or that action is retried. Platform owns
the result and the data. Earlier actions can be read but do not grant control.
Selected logs are bounded, rendered as text, and excluded from source or model
context and public cache. Source approval and release acceptance are separate.
