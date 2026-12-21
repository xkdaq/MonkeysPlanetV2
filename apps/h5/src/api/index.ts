import type {
  ApiResponse,
  MaterialCategoryDTO,
  MaterialDetailDTO,
  MaterialListItemDTO,
  MaterialSubjectDTO,
  NoticeItemDTO,
  PaginatedResult,
  SiteNoticeDTO,
  SupportConfigDTO,
  VisitEventType,
} from '@mp/shared';

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

export function resolveAssetUrl(path?: string | null): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  const text = await res.text();
  let json: ApiResponse<T> | null = null;
  try {
    json = text ? (JSON.parse(text) as ApiResponse<T>) : null;
  } catch {
    json = null;
  }
  if (!res.ok || !json || json.code !== 0) {
    throw new Error(json?.message || `服务暂不可用 (${res.status})`);
  }
  return json.data;
}

export function fetchNotices(): Promise<NoticeItemDTO[]> {
  return getJson('/api/v1/notices');
}

export function fetchSupportConfig(): Promise<SupportConfigDTO> {
  return getJson('/api/v1/support');
}

export async function submitFeedback(payload: {
  feedbackType: number;
  title?: string;
  content: string;
  contact?: string;
}): Promise<{ id: number }> {
  const res = await fetch(`${API_BASE}/api/v1/feedbacks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, source: 'h5' }),
  });
  const text = await res.text();
  let json: ApiResponse<{ id: number }> | null = null;
  try {
    json = text ? (JSON.parse(text) as ApiResponse<{ id: number }>) : null;
  } catch {
    json = null;
  }
  if (!res.ok || !json || json.code !== 0) {
    throw new Error(json?.message || '提交失败，请稍后重试');
  }
  return json.data;
}

export function fetchSiteNotice(): Promise<SiteNoticeDTO> {
  return getJson('/api/v1/notice');
}

export function fetchSubjects(): Promise<MaterialSubjectDTO[]> {
  return getJson('/api/v1/subjects');
}

export function fetchCategories(subjectId?: number): Promise<MaterialCategoryDTO[]> {
  const q = subjectId ? `?subjectId=${subjectId}` : '';
  return getJson(`/api/v1/categories${q}`);
}

export function fetchMaterials(params: {
  subjectId?: number;
  categoryId?: number;
  isTop?: 0 | 1;
  keyword?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<MaterialListItemDTO>> {
  const sp = new URLSearchParams();
  if (params.subjectId) sp.set('subjectId', String(params.subjectId));
  if (params.categoryId) sp.set('categoryId', String(params.categoryId));
  if (params.isTop !== undefined) sp.set('isTop', String(params.isTop));
  if (params.keyword?.trim()) sp.set('keyword', params.keyword.trim());
  sp.set('page', String(params.page ?? 1));
  sp.set('pageSize', String(params.pageSize ?? 12));
  return getJson(`/api/v1/materials?${sp.toString()}`);
}

export function fetchMaterialDetail(id: number): Promise<MaterialDetailDTO> {
  return getJson(`/api/v1/materials/${id}`);
}

export function reportVisit(payload: {
  eventType: VisitEventType;
  materialId?: number;
  materialTitle?: string;
  pagePath?: string;
}): void {
  const body = JSON.stringify({
    clientType: 'h5',
    pagePath: payload.pagePath || `${window.location.pathname}${window.location.search}`,
    ...payload,
  });

  if (navigator.sendBeacon) {
    const blob = new Blob([body], { type: 'application/json' });
    navigator.sendBeacon(`${API_BASE}/api/v1/visits`, blob);
    return;
  }

  void fetch(`${API_BASE}/api/v1/visits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {});
}
