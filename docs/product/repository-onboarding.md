# Repository onboarding

Operator-approved repository maintenance. Source and isolated conformance do not
activate these changes; the existing composed acceptance and Platform activation
procedure establishes the installed operating version.

Workspace Registry coordinates repository onboarding. Repository Control owns
GitHub creation, linkage, provider management and technical source controls.
Both surfaces use the same custody records, Intake decisions, source setup and
Inventory activation. There is no separate Console-owned admission decision.

## Operator path

1. Create or link the repository in **Repositories**. Its successful receipt
   confirms that provider operation, not readiness for project work.
2. Choose **Continue onboarding in Registry**, or open Workspace Registry,
   **Onboard workspace item**, then **Repository**. Select an already verified
   repository. Arrival from Repository Control selects its immutable provider ID
   automatically; details are read again from the custody owner.
3. **Continue onboarding** opens the existing repository details form. Review
   purpose, how source changes are checked and any required separate Security repository.
   **Record for setup and review** retains the proposed registration. Missing
   owner controls can then be prepared through **Review repository setup**.
   Existing valid controls are reused. See [Repository setup](repository-owner-setup.md).
4. After source controls are verified, review **Approve for activation**. The
   owner enforces its actual prerequisites; selecting the option is not approval
   evidence or activation. Preserve the original request if acknowledgement is lost.
5. **Review activation** opens Registry's existing eligible-record view, filtered
   to this repository. Review the actual prepared candidate and complete the
   existing activation workflow. Only current active Inventory establishes
   completed repository onboarding.

The onboarding view distinguishes the recorded workspace decision, verification
of source controls for that decision, and current activation. Unavailable or
contradictory records display a retry and keep project use blocked. History and
previous receipts do not establish current readiness. An already suspended or
retired Inventory record directs the user to its existing Registry lifecycle
record; it does not offer duplicate onboarding or fresh activation.

## Link an existing GitHub repository

1. In **Repositories**, choose **Link existing repository**. Paste its GitHub
   address and choose **Check repository**. This reads the repository and
   checks for an existing link. If the Console finds one, open that record.
   An archived repository must be unarchived on GitHub before you can link it.
2. Check the account, name and visibility. Choose **Dedicated** for one project
   or **Shared** for several. The Console generates the workspace identifier.
3. Choose **Review link**. Check the details and enter an approval note of at
   least 12 characters excluding surrounding spaces. **Edit details** keeps
   your draft. Changing the GitHub address clears the check and the note.
4. Choose **Verify and link repository** to save the link. GitHub settings
   stay unchanged. If the result is uncertain, choose **Check link status**
   to read the original request. Once linked, continue onboarding in Registry.

## Find a repository and resume work

In **Repositories**, search for a name, account, visibility or visible stage.
Both repository and request searches stop at 128 characters. Changing the
search cancels the previous search. The count cards show the matching account
and search across statuses. Select a card to narrow the list.

| Stage | What to do |
| --- | --- |
| Ready to register | Start onboarding in Workspace Registry. |
| Review pending | Continue the existing review in Registry. Avoid creating a second request. |
| Activation required | The decision is approved. Review activation in Registry before using the repository for managed work. |
| Registered | Workspace registration is active. Check the target workflow for any additional requirements. |
| Suspended, retired or outside the workspace | Inspect the existing Registry decision before choosing another action. |
| Unknown | Recheck the repository and workspace records. The stored setup result cannot confirm current registration. |

The **Onboarding** count combines the first three stages. **Needs attention**
includes blocked records. If counts disagree with the page the Console hides
the figures. Open **Data** and choose **Retry repository data**. If access
changes, check your permissions and use **Check access again**. A missing
original request requires a fresh read before a decision.

In **Requests**, open the original Proposal to change an existing repository
choice. Attach an already created repository only when it was created for that
request. A name accepts 100 characters and the creation purpose accepts 350.
The confirmation and request attachment notes accept 1,000 characters. Each
of these saved fields shows its remaining space. The GitHub URL is a lookup.
For a standalone link, see [Link an existing GitHub repository](#link-an-existing-github-repository).

## How the register checks a page

```mermaid
flowchart TD
  S[Search, account and status] --> W[Read original creation and link records]
  W --> H{Same bytes and verified list fields available?}
  H -->|Yes| C[Return up to 25 verified register rows]
  H -->|No| K[Check record structure, identity, bindings and integrity]
  K -->|Valid| C
  K -->|Invalid| Q[Report a read failure]
  C --> A[Limit to matching accounts]
  A --> P[Check installation registrations by repository name]
  A --> G[Check shared decisions by repository key]
  G --> V[Check selection, revision and identity]
  P --> V
  V --> R[Build status and search the same records]
  R --> L[Show matching rows]
  R --> T[Count the inspected records across statuses]
  T --> M{More records needed for totals?}
  M -->|Yes| N[Continue from the last counted page]
  M -->|No| X[Compare totals with visible rows]
  N --> X
  X -->|Conflict| U[Hide totals and offer a fresh read]
  X -->|Consistent| Y[Show counts]
  Y --> Z{All matches for the selected status shown?}
  Z -->|Yes| E[Disable Next]
  Z -->|No| F[Read the next rows on request]
  L -->|Next while counting| F
  F -->|No more matches| E
  F -->|More matches| L
  V -->|Missing or competing evidence| B[Keep unverified work blocked]
  L -->|Onboarding| O[Registry rechecks the original by provider ID]
  O --> D[Review and activation]
```

The repository service sends only the fields the list needs. It checks each
selected file again on every read. Unchanged files can reuse verified list
fields held in memory. A first read, an eviction or a change requires full
validation. The service keeps up to 10,000 rows of up to 1,536 serialized
bytes each. Larger rows still work and are checked in full each time.
Registration status comes from the current registration checks. Opening the
original or taking an action still uses the original record.

The Console asks the existing authenticated workspace service for up to 25
repository statuses. The service checks the current trusted revision on every
request and can reuse an index for that revision. A changed revision requires a
fresh snapshot. The response excludes unrelated inventory and publication
details. The separate installation registration read still verifies the GitHub
identity. A key identifies a record for lookup and grants no access by itself.

Rows and totals start with the same records. Counting continues in the
background while you browse the same results. Moving to the next page does
not restart the count. A fresh search or refresh starts a new check. A rare
or absent match can still require reading every record.

Once the count confirms that all matches are visible or on previous pages,
**Next** becomes unavailable. If you choose **Next** before counting finishes
and the service finds no more matches, the last populated page stays open.

A temporary failure can leave the previous rows visible for retry. If the
revision changes or the position expires, refresh before using the results.
Losing access clears the rows and totals. The two registration sources can
change independently. Counts never grant permission to publish, link or
activate a repository.

## Use gate

Before completed onboarding, inspection, history, approved source-control setup,
withdrawal and original-outcome recovery remain available. Normal project source
work and Delivery repository linkage require current active readiness.

OOS reuses the existing Inventory/WGCF readiness authority before resolving a new
Proposal repository dependency, preparing a repository-backed disposition or
handoff, and preparing/publishing a Prototype target. A creation/link receipt alone
cannot resolve project readiness. Backend checks apply independently of browser
controls and repeat before new source publication. Existing Delivery Catalog and
ordinary-source identity checks retain their current active-source requirements.
Stale, suspended, retired or unavailable authority never becomes permission to use
a repository. Recovery reads preserve original requests; they do not grant a new
source action.

Application verification is separate from onboarding. Early work can retain the
existing `unconfigured` application-verification posture; source review and
validation controls still apply. This flow introduces no mandatory application
test suite, deployment or CI policy beyond the owner's existing requirements.

## Records and project routes

Repository records describe source custody. Product records describe complete
applications/services; component records describe separately managed supporting
parts. Repository onboarding does not require creating all three.

Proposal reuse searches current Registry records, including internal project
registrations, using bounded pages and explicit partial-result guidance. A failed
Registry read cannot fall back to example or historical repositories.

Repository readiness does not grant publication or private-source export. The
existing public Studio route requires fresh public provider readback for internal
project sources, with exact provider identity. Private/internal, archived,
mismatched or unavailable sources cannot be published through that route.
Private-capable Delivery continues to use installation-private registrations and
its separately approved source permissions. No automatic model context or public
Studio publication is authorized by onboarding.

The old prototype-local **Repository Admission Run** and its writer are retired.
Historical demonstration receipts remain readable and explicitly labelled; they
cannot register, approve, activate or unlock a repository.

## Form and outcome usability

The details form uses the verified custody identity and available creation
description automatically. On reopening, answers from the latest completed,
matching, in-scope request can fill a pristine form. Edited drafts are not replaced,
pending requests are not treated as completed answers and no security choice is
guessed. Shared check IDs and other recorded specialist settings are retained;
source bindings are revalidated by the existing owner workflow before approval.

Review shows human-readable decisions, repository, purpose, security responsibility
and source-check approach. Category/role codes, provider IDs and source digests
remain inspectable in technical details. A completed setup decision offers
**Review repository setup**; a completed approval offers **Review activation**.
Neither outcome is labelled as completed repository onboarding. Pending, blocked,
rejected and cancelled requests explain their actual state and next action.

Loading history, preparing review and updating the original request use shared
waiting feedback. A failed read offers a retry without replacing failure with an
empty successful history. Browser waits respect the existing owner read/command
budgets. An interrupted submission keeps the original request ID and reviewed
decision; check the original outcome before another submission. Leaving this
uncertain result does not cancel the owner operation.
