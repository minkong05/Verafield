import type { Batch, MillDashboardSupplier, RenewalStatus, ReviewQueueItem, UUID } from "../types/api";
import { apiRequest } from "./client";

export function getMillDashboard(millId: UUID): Promise<MillDashboardSupplier[]> {
  return apiRequest(`/mills/${millId}/dashboard`);
}

export function getMillReviewQueue(millId: UUID): Promise<ReviewQueueItem[]> {
  return apiRequest(`/mills/${millId}/review-queue`);
}

export function getMillRenewalStatuses(millId: UUID): Promise<RenewalStatus[]> {
  return apiRequest(`/mills/${millId}/renewal-status`);
}

export function getMillBatches(millId: UUID): Promise<Batch[]> {
  return apiRequest(`/mills/${millId}/batches`);
}
