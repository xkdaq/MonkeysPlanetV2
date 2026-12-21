import type { FastifyInstance } from 'fastify';
import type { StatsOverviewDTO } from '@mp/shared';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { pool } from '../../db/index.js';
import { requireAdmin } from '../../plugins/auth.js';
import { calcChangeRate, normalizeDateRange } from '../../utils/date.js';
import { ok } from '../../utils/response.js';

const statsQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  clientType: z.enum(['all', 'h5', 'mini']).default('all'),
});

interface SummaryRow {
  pv: number;
  uv: number;
  detailView: number;
  baiduClick: number;
  quarkClick: number;
}

interface BreakdownRow {
  clientType: string;
  pv: number;
  uv: number;
  detailView: number;
  panClick: number;
}

interface TrendRow {
  visitDate: string;
  pv: number;
  uv: number;
  detailView: number;
  panClick: number;
}

interface HourlyRow {
  hour: string;
  pv: number;
  uv: number;
}

interface RankRow {
  materialId: number;
  materialTitle: string;
  detailView: number;
  baiduClick: number;
  quarkClick: number;
}

async function queryPeriodSummary(
  startDate: string,
  endDate: string,
  clientType: 'all' | 'h5' | 'mini',
): Promise<SummaryRow> {
  const params: unknown[] = [startDate, endDate];
  let clientFilter = '';
  if (clientType !== 'all') {
    clientFilter = ' AND client_type = ?';
    params.push(clientType);
  }

  const [rows] = await pool.query(
    `
    SELECT
      COUNT(1) AS pv,
      COUNT(DISTINCT ip) AS uv,
      COALESCE(SUM(CASE WHEN event_type = 'detail_view' THEN 1 ELSE 0 END), 0) AS detailView,
      COALESCE(SUM(CASE WHEN event_type = 'baidu_click' THEN 1 ELSE 0 END), 0) AS baiduClick,
      COALESCE(SUM(CASE WHEN event_type = 'quark_click' THEN 1 ELSE 0 END), 0) AS quarkClick
    FROM h5_visit_log
    WHERE visit_date BETWEEN ? AND ?${clientFilter}
    `,
    params,
  );

  const row = (rows as SummaryRow[])[0];
  return {
    pv: Number(row?.pv ?? 0),
    uv: Number(row?.uv ?? 0),
    detailView: Number(row?.detailView ?? 0),
    baiduClick: Number(row?.baiduClick ?? 0),
    quarkClick: Number(row?.quarkClick ?? 0),
  };
}

export async function adminStatsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAdmin);

  /**
   * GET /api/admin/stats/overview - 重构后的全量统计看板接口
   * 一次返回：带环比的核心 KPI + 转化率 + 双端占比 + 日趋势 + 24h 分时 + 热门资料 Top 20
   */
  app.get('/stats/overview', async (request) => {
    const query = statsQuerySchema.parse(request.query);
    const range = normalizeDateRange(query.startDate, query.endDate, 7);
    const clientParam = query.clientType !== 'all' ? query.clientType : null;

    const clientSql = clientParam ? ' AND client_type = ?' : '';
    const rangeParams = clientParam
      ? [range.startDate, range.endDate, clientParam]
      : [range.startDate, range.endDate];
    const hourlyParams = clientParam
      ? [range.endDate, clientParam]
      : [range.endDate];

    const [
      currentSummary,
      prevSummary,
      breakdownRes,
      trendRes,
      hourlyRes,
      rankRes,
    ] = await Promise.all([
      queryPeriodSummary(range.startDate, range.endDate, query.clientType),
      queryPeriodSummary(range.prevStartDate, range.prevEndDate, query.clientType),
      pool.query(
        `
        SELECT
          COALESCE(NULLIF(client_type, ''), 'h5') AS clientType,
          COUNT(1) AS pv,
          COUNT(DISTINCT ip) AS uv,
          COALESCE(SUM(CASE WHEN event_type = 'detail_view' THEN 1 ELSE 0 END), 0) AS detailView,
          COALESCE(SUM(CASE WHEN event_type IN ('baidu_click', 'quark_click') THEN 1 ELSE 0 END), 0) AS panClick
        FROM h5_visit_log
        WHERE visit_date BETWEEN ? AND ?
          AND COALESCE(NULLIF(client_type, ''), 'h5') IN ('h5', 'mini')
        GROUP BY COALESCE(NULLIF(client_type, ''), 'h5')
        `,
        [range.startDate, range.endDate],
      ),
      pool.query(
        `
        SELECT
          DATE_FORMAT(visit_date, '%Y-%m-%d') AS visitDate,
          COUNT(1) AS pv,
          COUNT(DISTINCT ip) AS uv,
          COALESCE(SUM(CASE WHEN event_type = 'detail_view' THEN 1 ELSE 0 END), 0) AS detailView,
          COALESCE(SUM(CASE WHEN event_type IN ('baidu_click', 'quark_click') THEN 1 ELSE 0 END), 0) AS panClick
        FROM h5_visit_log
        WHERE visit_date BETWEEN ? AND ?${clientSql}
        GROUP BY visit_date
        ORDER BY visit_date ASC
        `,
        rangeParams,
      ),
      pool.query(
        `
        SELECT
          DATE_FORMAT(create_time, '%H:00') AS hour,
          COUNT(1) AS pv,
          COUNT(DISTINCT ip) AS uv
        FROM h5_visit_log
        WHERE visit_date = ?${clientSql}
        GROUP BY DATE_FORMAT(create_time, '%H:00')
        ORDER BY hour ASC
        `,
        hourlyParams,
      ),
      pool.query(
        `
        SELECT
          material_id AS materialId,
          COALESCE(MAX(material_title), CONCAT('资料 #', material_id)) AS materialTitle,
          COALESCE(SUM(CASE WHEN event_type = 'detail_view' THEN 1 ELSE 0 END), 0) AS detailView,
          COALESCE(SUM(CASE WHEN event_type = 'baidu_click' THEN 1 ELSE 0 END), 0) AS baiduClick,
          COALESCE(SUM(CASE WHEN event_type = 'quark_click' THEN 1 ELSE 0 END), 0) AS quarkClick,
          COALESCE(SUM(CASE WHEN event_type IN ('baidu_click', 'quark_click') THEN 1 ELSE 0 END), 0) AS panClick
        FROM h5_visit_log
        WHERE visit_date BETWEEN ? AND ?
          AND material_id IS NOT NULL
          AND event_type IN ('detail_view', 'baidu_click', 'quark_click')${clientSql}
        GROUP BY material_id
        ORDER BY panClick DESC, detailView DESC
        LIMIT 20
        `,
        rangeParams,
      ),
    ]);

    const curPanClick = currentSummary.baiduClick + currentSummary.quarkClick;
    const prevPanClick = prevSummary.baiduClick + prevSummary.quarkClick;
    const conversionRate =
      currentSummary.detailView > 0
        ? Number(((curPanClick / currentSummary.detailView) * 100).toFixed(1))
        : 0;

    // 补齐区间内每一天（无数据日补 0，图表更顺滑）
    const trendMap = new Map<string, TrendRow>();
    for (const r of trendRes[0] as TrendRow[]) {
      trendMap.set(r.visitDate, r);
    }
    const trend = range.dates.map((date) => {
      const hit = trendMap.get(date);
      return {
        date,
        pv: Number(hit?.pv ?? 0),
        uv: Number(hit?.uv ?? 0),
        detailView: Number(hit?.detailView ?? 0),
        panClick: Number(hit?.panClick ?? 0),
      };
    });

    // 补齐 00:00 ~ 23:00
    const hourlyMap = new Map<string, HourlyRow>();
    for (const r of hourlyRes[0] as HourlyRow[]) {
      hourlyMap.set(r.hour, r);
    }
    const hourly = Array.from({ length: 24 }, (_, idx) => {
      const hour = `${String(idx).padStart(2, '0')}:00`;
      const hit = hourlyMap.get(hour);
      return {
        hour,
        pv: Number(hit?.pv ?? 0),
        uv: Number(hit?.uv ?? 0),
      };
    });

    const topMaterials = (rankRes[0] as RankRow[]).map((r) => {
      const detailView = Number(r.detailView ?? 0);
      const baiduClick = Number(r.baiduClick ?? 0);
      const quarkClick = Number(r.quarkClick ?? 0);
      const panClick = baiduClick + quarkClick;
      return {
        materialId: Number(r.materialId),
        materialTitle: r.materialTitle,
        detailView,
        baiduClick,
        quarkClick,
        panClick,
        conversionRate:
          detailView > 0 ? Number(((panClick / detailView) * 100).toFixed(1)) : 0,
      };
    });

    const clientBreakdown = (breakdownRes[0] as BreakdownRow[]).map((r) => ({
      clientType: r.clientType,
      pv: Number(r.pv ?? 0),
      uv: Number(r.uv ?? 0),
      detailView: Number(r.detailView ?? 0),
      panClick: Number(r.panClick ?? 0),
    }));

    // 额外附带：当前资源总览数量，避免未用 import warning
    void sql;

    const payload: StatsOverviewDTO = {
      startDate: range.startDate,
      endDate: range.endDate,
      clientType: query.clientType,
      kpi: {
        pv: {
          value: currentSummary.pv,
          previousValue: prevSummary.pv,
          changeRate: calcChangeRate(currentSummary.pv, prevSummary.pv),
        },
        uv: {
          value: currentSummary.uv,
          previousValue: prevSummary.uv,
          changeRate: calcChangeRate(currentSummary.uv, prevSummary.uv),
        },
        detailView: {
          value: currentSummary.detailView,
          previousValue: prevSummary.detailView,
          changeRate: calcChangeRate(
            currentSummary.detailView,
            prevSummary.detailView,
          ),
        },
        panClick: {
          value: curPanClick,
          previousValue: prevPanClick,
          changeRate: calcChangeRate(curPanClick, prevPanClick),
        },
        baiduClick: {
          value: currentSummary.baiduClick,
          previousValue: prevSummary.baiduClick,
          changeRate: calcChangeRate(
            currentSummary.baiduClick,
            prevSummary.baiduClick,
          ),
        },
        quarkClick: {
          value: currentSummary.quarkClick,
          previousValue: prevSummary.quarkClick,
          changeRate: calcChangeRate(
            currentSummary.quarkClick,
            prevSummary.quarkClick,
          ),
        },
        conversionRate,
      },
      clientBreakdown,
      trend,
      hourly,
      topMaterials,
    };

    return ok(payload);
  });
}
