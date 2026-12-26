import { getMillReviewQueue } from "../api/dashboard";
import { usesMockData } from "./dashboard";
import { reviewItems as mockReviewItems } from "../mocks/dashboard";
import type { UUID } from "../types/api";
import type { ReviewItem } from "../types/ui";

export async function loadReviewQueue(millId: UUID): Promise<ReviewItem[]> {
  if (usesMockData) return mockReviewItems;
  return (await getMillReviewQueue(millId)).map((item) => ({
    id: item.id,
    householdId: item.household_id,
    supplierName: item.supplier_name,
    district: item.district,
    category: item.category,
    summary: item.summary,
    priority: item.priority,
  }));
}
