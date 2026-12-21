import { ref } from 'vue';
import type { FeedbackItemDTO, PaginatedResult } from '@mp/shared';
import { apiRequest } from '../api/client';

export const pendingFeedbackCount = ref(0);

export function setPendingFeedbackCount(count: number) {
  pendingFeedbackCount.value = Math.max(0, Number(count) || 0);
}

export async function refreshPendingFeedbackCount() {
  try {
    const res = await apiRequest<PaginatedResult<FeedbackItemDTO> & { pendingCount?: number }>(
      '/api/admin/feedbacks?status=0&page=1&pageSize=1',
    );
    pendingFeedbackCount.value = res.pendingCount ?? res.total ?? 0;
  } catch {
    // 静默忽略
  }
}
