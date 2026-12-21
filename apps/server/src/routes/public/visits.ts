import type { FastifyInstance } from 'fastify';
import { CLIENT_TYPES, VISIT_EVENT_TYPES } from '@mp/shared';
import { z } from 'zod';
import { db } from '../../db/index.js';
import { visitLogs } from '../../db/schema.js';
import { formatShanghaiDate } from '../../utils/date.js';
import { ok } from '../../utils/response.js';

const BOT_UA_RE =
  /bot|spider|crawler|slurp|bingpreview|facebookexternalhit|headlesschrome|lighthouse|curl\/|wget\/|python-requests/i;

const visitPayloadSchema = z.object({
  eventType: z.enum(VISIT_EVENT_TYPES),
  clientType: z.enum(CLIENT_TYPES).default('h5'),
  materialId: z.coerce.number().int().positive().optional().nullable(),
  materialTitle: z.string().trim().max(200).optional().nullable(),
  pagePath: z.string().trim().max(500).optional().nullable(),
});

function resolveClientIp(request: {
  headers: Record<string, string | string[] | undefined>;
  ip: string;
}): string {
  const xff = request.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0]!.trim().slice(0, 128);
  }
  const realIp = request.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 128);
  }
  return (request.ip || '').slice(0, 128);
}

export async function publicVisitRoutes(app: FastifyInstance): Promise<void> {
  /**
   * POST /api/v1/visits - H5 / 小程序统一访问与网盘点击上报
   */
  app.post(
    '/visits',
    {
      config: {
        rateLimit: {
          max: 120,
          timeWindow: '1 minute',
        },
      },
    },
    async (request) => {
      const payload = visitPayloadSchema.parse(request.body);
      const userAgent = String(request.headers['user-agent'] || '').slice(0, 1000);

      // 自动过滤常见爬虫流量，保证统计面板数据干净
      if (userAgent && BOT_UA_RE.test(userAgent)) {
        return ok({ recorded: false });
      }

      const referer = String(request.headers.referer || '').slice(0, 500) || null;
      const ip = resolveClientIp(request);
      const now = new Date();
      const visitDate = formatShanghaiDate(now);

      // 异步写入日志，不阻塞客户端渲染
      void db
        .insert(visitLogs)
        .values({
          eventType: payload.eventType,
          clientType: payload.clientType,
          materialId: payload.materialId ?? null,
          materialTitle: payload.materialTitle ?? null,
          pagePath: payload.pagePath ?? null,
          referer,
          ip,
          userAgent: userAgent || null,
          visitDate,
          createTime: now,
        })
        .catch((err) => {
          app.log.warn({ err }, '写入访问统计日志失败');
        });

      return ok({ recorded: true });
    },
  );
}
