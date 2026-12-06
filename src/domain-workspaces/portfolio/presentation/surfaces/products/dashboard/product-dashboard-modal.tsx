"use client";

import { useEffect, useState } from "react";

import {
  TerasActionButton,
  TerasContentRegion,
  TerasActionRow,
  TerasContentTray,
  TerasEmptyState,
  TerasMetadataList,
  TerasModalShell,
  TerasPanel,
  TerasPanelHeader,
  TerasPrimarySideLayout,
  TerasSegmentedControl,
  TerasStatusPill,
  TerasSummaryCard,
  TerasSummaryCardGrid,
  TerasTimeline,
  TerasTimelineItem,
  TerasTrayStack,
  TerasZone,
} from "@/teras";
import type { ProductPortfolioEntry } from "@/domain-workspaces/portfolio/domain/product-portfolio-entry-types";
import type { ProductPortfolioHistoryEvent } from "@/domain-workspaces/portfolio/read-model/types/product-portfolio-history-types";
import type {
  ProductMaintenanceComposition,
  ProductMaintenanceMode,
} from "@/domain-workspaces/portfolio/live-runtime/product-maintenance-live-types";
import { resolveProductMaintenanceStep } from "@/domain-workspaces/portfolio/live-runtime/product-maintenance-sequence";
import {
  formatProductTimestamp,
  productDashboardAccessLabel,
  productDashboardAccessTone,
  productDashboardCanOpenTarget,
  productDashboardHistoryRows,
  productDashboardIdentityFacts,
  productDashboardMaturityFacts,
  productDashboardOwnershipFacts,
  productDashboardPrimaryTargetFacts,
  productDashboardProfileFacts,
  productDashboardReleaseFacts,
  productDashboardRetainedReferences,
  productDashboardRuntimeFacts,
  productDashboardSecurityFacts,
  productDashboardSourceFacts,
  productDashboardSourceVersionFacts,
  productDashboardSummaryCards,
  productDashboardTabs,
  type ProductDashboardTabId,
} from "./product-dashboard-view-model.ts";
import {
  productSelectedPanelStatus,
  productSelectedPanelTone,
} from "../products-view-model.ts";

export function ProductDashboardModal({
  entry,
  historyEvents,
  maintenanceRuntime,
  onClose,
  onManageListing,
  onOpenPrimaryTarget,
  onOpenPublication,
  onOpenWorkspaceRegistry,
}: {
  entry: ProductPortfolioEntry | null;
  historyEvents: ProductPortfolioHistoryEvent[];
  maintenanceRuntime: {
    composition: ProductMaintenanceComposition | null;
    error: string | null;
    mode: ProductMaintenanceMode | null;
  };
  onClose: () => void;
  onManageListing: (entry: ProductPortfolioEntry) => void;
  onOpenPrimaryTarget: (entry: ProductPortfolioEntry) => void;
  onOpenPublication: (entry: ProductPortfolioEntry) => void;
  onOpenWorkspaceRegistry: (entry: ProductPortfolioEntry) => void;
}) {
  const [activeTab, setActiveTab] = useState<ProductDashboardTabId>("overview");

  useEffect(() => {
    setActiveTab("overview");
  }, [entry?.identity.productId]);

  if (!entry) {
    return null;
  }

  const productTone = productSelectedPanelTone(entry);
  const productStatus = productSelectedPanelStatus(entry);
  const accessTone = productDashboardAccessTone(entry);
  const canOpenTarget = productDashboardCanOpenTarget(entry);
  const canManageListing = entry.listing.state !== "retired";
  const maintenanceStep = maintenanceRuntime.composition
    ? resolveProductMaintenanceStep(maintenanceRuntime.composition)
    : null;

  return (
    <TerasModalShell
      bodyLayout="fill"
      description="Stable product cockpit for identity, operating posture, release evidence, listing, and recorded history."
      footer={
        <TerasActionButton onClick={onClose} emphasis="secondary">
          Back to Products
        </TerasActionButton>
      }
      kicker="Product Portfolio"
      onClose={onClose}
      height="fill"
      surfaceId="product-dashboard"
      title="Product Dashboard"
      width="large"
    >
      <TerasPrimarySideLayout
        data-product-dashboard={entry.identity.productId}
        primaryTop={
          <TerasZone fit="content">
            <TerasPanel frame="padded" treatment="rail" tone={productTone}>
              <TerasPanelHeader
                actions={
                  <TerasStatusPill tone={productTone}>
                    {productStatus}
                  </TerasStatusPill>
                }
                actionsLayout="inline"
                description={entry.identity.summary}
                kicker="Managed Product"
                title={entry.identity.displayName}
              />
              <TerasMetadataList
                items={productDashboardIdentityFacts(entry)}
                shape="line"
                topOffset="compact"
                treatment="chip"
                wrap
              />
            </TerasPanel>

            <TerasSummaryCardGrid columns={5}>
              {productDashboardSummaryCards(entry).map((card) => (
                <TerasSummaryCard
                  key={card.label}
                  label={card.label}
                  tone={card.tone}
                  value={card.value}
                  variant="dense"
                />
              ))}
            </TerasSummaryCardGrid>
          </TerasZone>
        }
        primaryMain={
          <TerasZone fit="fill">
            <TerasSegmentedControl
              ariaLabel="Select Product Dashboard section"
              layout="fill"
              size="large"
              onValueChange={setActiveTab}
              options={productDashboardTabs}
              value={activeTab}
            />
            <ProductDashboardTabContent
              activeTab={activeTab}
              entry={entry}
              historyEvents={historyEvents}
              maintenance={maintenanceRuntime.composition}
            />
          </TerasZone>
        }
        sideFill={
          <TerasContentRegion fill gap="normal" scroll>
            <TerasPanel
              frame="padded"
              treatment="rail"
              fit="content"
              spacing="normal"
              tone={accessTone}
            >
              <TerasPanelHeader
                actions={
                  <TerasStatusPill tone={accessTone}>
                    {productDashboardAccessLabel(entry)}
                  </TerasStatusPill>
                }
                actionsLayout="inline"
                description="Open the verified primary product experience published by its product component."
                kicker="Product Access"
                title={entry.experience.primaryTarget.label}
              />
              <TerasMetadataList
                items={productDashboardPrimaryTargetFacts(entry)}
              />
              <TerasActionRow spacing="normal">
                <TerasActionButton
                  disabled={!canOpenTarget}
                  onClick={() => onOpenPrimaryTarget(entry)}
                  title={
                    canOpenTarget
                      ? undefined
                      : "A verified direct target is not available."
                  }
                  emphasis="primary"
                >
                  Open Product
                </TerasActionButton>
              </TerasActionRow>
            </TerasPanel>

            <TerasPanel
              frame="padded"
              treatment="rail"
              fit="content"
              spacing="normal"
              tone={canManageListing ? "warn" : "muted"}
            >
              <TerasPanelHeader
                description={
                  canManageListing
                    ? "Change catalog visibility, audience, featured placement, and order in Listing settings."
                    : "Retired product listings remain read-only."
                }
                kicker="Portfolio Listing"
                title={canManageListing ? "Manage listing" : "Listing retired"}
              />
              <TerasActionRow spacing="normal">
                <TerasActionButton
                  disabled={!canManageListing}
                  onClick={() => onManageListing(entry)}
                  emphasis="primary"
                >
                  Listing settings
                </TerasActionButton>
              </TerasActionRow>
            </TerasPanel>

            <TerasPanel
              frame="padded"
              treatment="rail"
              fit="content"
              spacing="normal"
              tone={maintenanceRuntime.error ? "danger" : maintenanceRuntime.composition ? "warn" : "muted"}
            >
              <TerasPanelHeader
                description={maintenanceRuntime.error ?? (
                  maintenanceStep
                    ? maintenanceStep.description
                    : maintenanceRuntime.mode?.mode === "disconnected-preview"
                      ? "Lifecycle maintenance is not commissioned."
                      : "No governed publication binding is available for this product."
                )}
                kicker="Product Lifecycle"
                title={maintenanceRuntime.composition
                  ? `${maintenanceRuntime.composition.inventory_lifecycle.posture} · ${maintenanceRuntime.composition.maintenance.publication.posture}`
                  : "Unavailable"}
              />
              <TerasActionRow spacing="normal">
                <TerasActionButton
                  disabled={!maintenanceStep?.surface}
                  onClick={() => {
                    if (maintenanceStep?.surface === "workspace-registry") {
                      onOpenWorkspaceRegistry(entry);
                    } else if (maintenanceStep?.surface === "product-publication") {
                      onOpenPublication(entry);
                    }
                  }}
                  emphasis="primary"
                >
                  {maintenanceStep?.label ?? "Maintenance unavailable"}
                </TerasActionButton>
              </TerasActionRow>
            </TerasPanel>
          </TerasContentRegion>
        }
      />
    </TerasModalShell>
  );
}

function ProductDashboardTabContent({
  activeTab,
  entry,
  historyEvents,
  maintenance,
}: {
  activeTab: ProductDashboardTabId;
  entry: ProductPortfolioEntry;
  historyEvents: ProductPortfolioHistoryEvent[];
  maintenance: ProductMaintenanceComposition | null;
}) {
  switch (activeTab) {
    case "overview":
      return (
        <TerasPanel spacing="normal"
          frame="padded"
          treatment="neutral"
          fit="fill"
          layout="header-body"
          overflow="hidden"
        >
          <TerasPanelHeader
            description="Canonical product classification, source identity, and responsible components."
            kicker="Product Record"
            title="Profile and responsibility"
          />
          <TerasContentRegion fill gap="normal" scroll>
            <TerasTrayStack columns={2}>
              <TerasContentTray kicker="Product Profile">
                <TerasMetadataList
                  items={productDashboardProfileFacts(entry)}
                />
              </TerasContentTray>
              <TerasContentTray kicker="Responsibility">
                <TerasMetadataList
                  items={productDashboardOwnershipFacts(entry)}
                />
              </TerasContentTray>
            </TerasTrayStack>
            {maintenance ? (
              <TerasTrayStack columns={2}>
                <TerasContentTray kicker="Lifecycle and Publication">
                  <TerasMetadataList items={productMaintenanceStateFacts(maintenance)} />
                </TerasContentTray>
                <TerasContentTray kicker="Platform Health">
                  <TerasMetadataList items={productMaintenanceHealthFacts(maintenance)} />
                </TerasContentTray>
              </TerasTrayStack>
            ) : null}
            <TerasContentTray kicker="Source Record">
              <TerasMetadataList items={productDashboardSourceFacts(entry)} />
            </TerasContentTray>
          </TerasContentRegion>
        </TerasPanel>
      );
    case "operations":
      return (
        <TerasPanel spacing="normal"
          frame="padded"
          treatment="neutral"
          fit="fill"
          layout="header-body"
          overflow="hidden"
        >
          <TerasPanelHeader
            description="Current runtime observation, release evidence, and access posture."
            kicker="Operating Record"
            title="Runtime, release, and security"
          />
          <TerasContentRegion fill gap="normal" scroll>
            <TerasTrayStack columns={2}>
              <TerasContentTray kicker="Runtime">
                <TerasMetadataList
                  items={productDashboardRuntimeFacts(entry)}
                />
              </TerasContentTray>
              <TerasContentTray kicker="Maturity">
                <TerasMetadataList
                  items={productDashboardMaturityFacts(entry)}
                />
              </TerasContentTray>
            </TerasTrayStack>
            <TerasTrayStack columns={2}>
              <TerasContentTray kicker="Release">
                <TerasMetadataList
                  items={productDashboardReleaseFacts(entry)}
                />
              </TerasContentTray>
              <TerasContentTray kicker="Security">
                <TerasMetadataList
                  items={productDashboardSecurityFacts(entry)}
                />
              </TerasContentTray>
            </TerasTrayStack>
          </TerasContentRegion>
        </TerasPanel>
      );
    case "history":
      const historyRows = productDashboardHistoryRows(historyEvents);

      return (
        <TerasPanel spacing="normal"
          frame="padded"
          treatment="neutral"
          fit="fill"
          layout="header-body"
          overflow="hidden"
        >
          <TerasPanelHeader
            actions={
              <TerasStatusPill tone={historyRows.length > 0 ? "info" : "muted"}>
                {historyRows.length} events
              </TerasStatusPill>
            }
            actionsLayout="inline"
            description="Ordered source publications and accepted prototype-local Portfolio receipts."
            kicker="Product History"
            title="Product trail"
          />
          <TerasContentRegion fill gap="normal" scroll>
            {historyRows.length > 0 ? (
              <TerasTimeline ariaLabel="Product Portfolio history">
                {historyRows.map((row, index) => (
                  <TerasTimelineItem
                    detail={row.detail}
                    displayTimestamp={formatProductTimestamp(row.timestamp)}
                    key={`${row.label}-${row.timestamp}-${index}`}
                    label={row.label}
                    status={row.status}
                    timestamp={row.timestamp}
                    tone={row.tone}
                  />
                ))}
              </TerasTimeline>
            ) : (
              <TerasEmptyState>
                No product history event is available.
              </TerasEmptyState>
            )}
            {maintenance && maintenance.maintenance.history.length > 0 ? (
              <TerasTimeline ariaLabel="Authoritative product maintenance history">
                {maintenance.maintenance.history.map((event) => (
                  <TerasTimelineItem
                    detail={`${event.publication_posture} · receipt ${event.receipt_ref.id}`}
                    displayTimestamp={formatProductTimestamp(event.recorded_at)}
                    key={`${event.sequence}-${event.receipt_ref.digest}`}
                    label={`${event.action} · version ${event.publication_version}`}
                    status="Source receipt"
                    timestamp={event.recorded_at}
                    tone="info"
                  />
                ))}
              </TerasTimeline>
            ) : null}
            <TerasTrayStack columns={2}>
              <TerasContentTray kicker="Source Versions">
                <TerasMetadataList
                  items={productDashboardSourceVersionFacts(entry)}
                />
              </TerasContentTray>
              <TerasContentTray kicker="Retained References">
                <TerasMetadataList
                  items={productDashboardRetainedReferences(entry)}
                />
              </TerasContentTray>
            </TerasTrayStack>
          </TerasContentRegion>
        </TerasPanel>
      );
  }
}

function productMaintenanceStateFacts(composition: ProductMaintenanceComposition) {
  return [
    { label: "Current Lifecycle", value: composition.inventory_lifecycle.posture },
    { label: "Publication Evidence Lifecycle", value: composition.maintenance.lifecycle.state },
    { label: "Publication", value: composition.maintenance.publication.posture },
    { label: "Publication Version", value: String(composition.maintenance.publication.version) },
    { label: "Evidence", value: composition.maintenance.evidence_posture.state },
    { label: "Workflow route", value: `${composition.maintenance.owner_route.repo}@${composition.maintenance.owner_route.revision}` },
  ];
}

function productMaintenanceHealthFacts(composition: ProductMaintenanceComposition) {
  return [
    { label: "Availability", value: composition.health.availability.state },
    { label: "Freshness", value: composition.health.freshness },
    { label: "Issues", value: composition.health.issues.codes.join(", ") || "None" },
    { label: "Runtime responsibility", value: composition.health.runtimeOwner },
    { label: "Recovery", value: composition.health.recovery.runbookRef },
  ];
}
