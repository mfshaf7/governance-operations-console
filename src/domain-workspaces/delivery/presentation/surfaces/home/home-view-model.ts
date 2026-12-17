import {
  getDeliveryAttentionItems,
  type DeliveryReadModel,
  type DeliveryTone,
} from "../../../read-model/index.ts";

import { getDeliveryHomeRecentActivity } from "./home-activity-model.ts";
import type { DeliveryHomeViewModel } from "./home-types.ts";

export type {
  DeliveryHomeActionSurfaceId,
  DeliveryHomeAttentionItem,
  DeliveryHomeRecentActivity,
  DeliveryHomeTarget,
  DeliveryHomeViewModel,
} from "./home-types.ts";

export function deliveryHomeRecentActivityPanelProjection(eventCount: number) {
  const tone: DeliveryTone = eventCount > 0 ? "info" : "muted";

  return {
    statusLabel: `${eventCount} events`,
    tone,
  };
}

export function getDeliveryHomeViewModel(
  model: DeliveryReadModel,
): DeliveryHomeViewModel {
  const attentionQueue = getDeliveryAttentionItems(model);
  const recentActivity = getDeliveryHomeRecentActivity(model);

  return {
    attentionQueue,
    recentActivity,
  };
}
