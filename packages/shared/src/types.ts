/**
 * MonkeysPlanet V2 共享类型、枚举与统一接口契约
 */

export const CLIENT_TYPES = ['h5', 'mini'] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export const VISIT_EVENT_TYPES = [
  'page_view',
  'detail_view',
  'baidu_click',
  'quark_click',
  'search',
] as const;
export type VisitEventType = (typeof VISIT_EVENT_TYPES)[number];

export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T;
}

export interface PaginatedResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface MaterialSubjectDTO {
  id: number;
  name: string;
  code: string;
  sort: number;
  status: number;
  createTime: string | null;
  updateTime: string | null;
}

export interface MaterialCategoryDTO {
  id: number;
  subjectId: number;
  subjectName: string | null;
  name: string;
  code: string;
  sort: number;
  status: number;
  createTime: string | null;
  updateTime: string | null;
}

export interface MaterialListItemDTO {
  id: number;
  title: string;
  coverImage: string | null;
  subjectId: number | null;
  subjectName: string | null;
  categoryId: number | null;
  categoryName: string | null;
  tags: string[];
  hasBaidu: boolean;
  hasQuark: boolean;
  isTop: number;
  sort: number;
  status: number;
  createTime: string | null;
  updateTime: string | null;
}

export interface MaterialDetailDTO extends MaterialListItemDTO {
  content: string | null;
  baiduUrl: string | null;
  baiduCode: string | null;
  quarkUrl: string | null;
  quarkCode: string | null;
  linkRemark: string | null;
}

export interface AdminUserDTO {
  id: number;
  username: string;
  nickname: string;
  lastLoginAt: string | null;
}

export interface SiteNoticeDTO {
  enabled: boolean;
  content: string;
}

export interface NoticeItemDTO {
  id: number;
  content: string;
  sort: number;
  status: number;
  createTime: string | null;
  updateTime: string | null;
}

export interface FeedbackItemDTO {
  id: number;
  userId: number | null;
  nickname: string | null;
  contact: string | null;
  feedbackType: number;
  source: string | null;
  title: string;
  content: string;
  images: string | null;
  status: number;
  handleRemark: string | null;
  handleTime: string | null;
  createTime: string | null;
}

export interface SupportConfigDTO {
  wechatId: string;
  qrcodeUrl: string;
  officialAccount: string;
  email: string;
  tip: string;
}

export interface StatsKpiMetric {
  value: number;
  previousValue: number;
  changeRate: number | null; // 百分比，例如 12.5 表示 +12.5%
}

export interface StatsOverviewDTO {
  startDate: string;
  endDate: string;
  clientType: ClientType | 'all';
  kpi: {
    pv: StatsKpiMetric;
    uv: StatsKpiMetric;
    detailView: StatsKpiMetric;
    panClick: StatsKpiMetric;
    baiduClick: StatsKpiMetric;
    quarkClick: StatsKpiMetric;
    conversionRate: number; // panClick / detailView * 100
  };
  clientBreakdown: Array<{
    clientType: string;
    pv: number;
    uv: number;
    detailView: number;
    panClick: number;
  }>;
  trend: Array<{
    date: string;
    pv: number;
    uv: number;
    detailView: number;
    panClick: number;
  }>;
  hourly: Array<{
    hour: string;
    pv: number;
    uv: number;
  }>;
  topMaterials: Array<{
    materialId: number;
    materialTitle: string;
    detailView: number;
    baiduClick: number;
    quarkClick: number;
    panClick: number;
    conversionRate: number;
  }>;
}
