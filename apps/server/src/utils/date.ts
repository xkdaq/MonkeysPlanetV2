/**
 * GMT+8（Asia/Shanghai）日期工具，确保与 MySQL 中的 visit_date 和 create_time 口径一致
 */
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

export function formatShanghaiDate(date: Date = new Date()): string {
  const shanghai = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  const y = shanghai.getUTCFullYear();
  const m = String(shanghai.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shanghai.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  return String(value);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeDateRange(
  startDate?: string,
  endDate?: string,
  defaultDays = 7,
): {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  dates: string[];
} {
  const todayStr = formatShanghaiDate(new Date());
  const validEnd = endDate && DATE_RE.test(endDate) ? endDate : todayStr;
  let validStart = startDate && DATE_RE.test(startDate) ? startDate : '';

  const endMs = Date.parse(`${validEnd}T00:00:00Z`);
  let startMs: number;
  if (validStart) {
    startMs = Date.parse(`${validStart}T00:00:00Z`);
  } else {
    startMs = endMs - (defaultDays - 1) * 86_400_000;
  }

  // 防呆：如果开始晚于结束则交换，且限制最大查询跨度 365 天
  if (startMs > endMs) {
    const tmp = startMs;
    startMs = endMs;
    validStart = formatUtcYmd(startMs);
    return normalizeDateRange(validStart, formatUtcYmd(tmp), defaultDays);
  }

  const maxSpanMs = 365 * 86_400_000;
  if (endMs - startMs > maxSpanMs) {
    startMs = endMs - maxSpanMs;
  }

  const dayCount = Math.floor((endMs - startMs) / 86_400_000) + 1;
  const prevEndMs = startMs - 86_400_000;
  const prevStartMs = prevEndMs - (dayCount - 1) * 86_400_000;

  const dates: string[] = [];
  for (let i = 0; i < dayCount; i++) {
    dates.push(formatUtcYmd(startMs + i * 86_400_000));
  }

  return {
    startDate: formatUtcYmd(startMs),
    endDate: formatUtcYmd(endMs),
    prevStartDate: formatUtcYmd(prevStartMs),
    prevEndDate: formatUtcYmd(prevEndMs),
    dates,
  };
}

function formatUtcYmd(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function calcChangeRate(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current > 0 ? 100 : null;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}
