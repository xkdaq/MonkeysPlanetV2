import type { FastifyInstance } from 'fastify';
import type { FeedbackItemDTO } from '@mp/shared';
import { and, desc, eq, like, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import { feedbacks } from '../../db/schema.js';
import { requireAdmin } from '../../plugins/auth.js';
import { formatIsoOrNull } from '../../utils/date.js';
import { fail, ok, paginate } from '../../utils/response.js';

const TYPE_LABELS: Record<number, string> = {
  1: '功能建议',
  2: '内容错误',
  3: '账号问题',
  4: '其他问题',
  5: '求资料',
  6: '链接失效',
};

const publicSubmitSchema = z.object({
  feedbackType: z.coerce.number().int().min(1).max(6).default(6),
  title: z.string().trim().max(200).optional(),
  content: z.string().trim().min(1, '请输入详细描述').max(2000, '描述最多 2000 字'),
  contact: z.string().trim().max(100).optional().nullable(),
  nickname: z.string().trim().max(50).optional().nullable(),
  source: z.string().trim().max(20).default('h5'),
});

const adminListSchema = z.object({
  status: z.coerce.number().int().min(0).max(3).optional(),
  feedbackType: z.coerce.number().int().min(1).max(6).optional(),
  source: z.string().trim().max(20).optional(),
  keyword: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(15),
});

const handleBodySchema = z.object({
  status: z.coerce.number().int().min(0).max(3),
  handleRemark: z.string().trim().max(2000).optional().nullable(),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

function toFeedbackDto(row: typeof feedbacks.$inferSelect): FeedbackItemDTO {
  return {
    id: row.id,
    userId: row.userId ?? null,
    nickname: row.nickname ?? null,
    contact: row.contact ?? null,
    feedbackType: row.feedbackType ?? 4,
    source: row.source ?? 'mp',
    title: row.title,
    content: row.content,
    images: row.images ?? null,
    status: row.status ?? 0,
    handleRemark: row.handleRemark ?? null,
    handleTime: formatIsoOrNull(row.handleTime),
    createTime: formatIsoOrNull(row.createTime),
  };
}

export async function publicFeedbackRoutes(app: FastifyInstance): Promise<void> {
  /**
   * POST /api/v1/feedbacks - 匿名提交问题反馈，直接落入原 sys_feedback 表
   */
  app.post(
    '/feedbacks',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (request) => {
      const body = publicSubmitSchema.parse(request.body);
      const now = new Date();
      const title = body.title?.trim() || TYPE_LABELS[body.feedbackType] || '其他问题';

      const [inserted] = await db
        .insert(feedbacks)
        .values({
          userId: null,
          nickname: body.nickname?.trim() || 'H5访客',
          contact: body.contact?.trim() || null,
          feedbackType: body.feedbackType,
          source: body.source || 'h5',
          title,
          content: body.content,
          status: 0,
          createTime: now,
          updateTime: now,
        })
        .$returningId();

      return ok({ id: inserted?.id }, '反馈已提交，感谢您的支持！');
    },
  );
}

export async function adminFeedbackRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAdmin);

  /**
   * GET /api/admin/feedbacks - 查询历史与新增反馈列表（分页 + 待处理统计）
   */
  app.get('/feedbacks', async (request) => {
    const query = adminListSchema.parse(request.query);
    const conditions = [];

    if (query.status !== undefined) {
      conditions.push(eq(feedbacks.status, query.status));
    }
    if (query.feedbackType !== undefined) {
      conditions.push(eq(feedbacks.feedbackType, query.feedbackType));
    }
    if (query.source) {
      conditions.push(eq(feedbacks.source, query.source));
    }
    if (query.keyword) {
      const pattern = `%${query.keyword}%`;
      const kwCond = or(
        like(feedbacks.title, pattern),
        like(feedbacks.content, pattern),
        like(feedbacks.contact, pattern),
        like(feedbacks.nickname, pattern),
      );
      if (kwCond) conditions.push(kwCond);
    }

    const whereClause = conditions.length ? and(...conditions) : undefined;

    const [countRes, pendingRes, rows] = await Promise.all([
      db.select({ total: sql<number>`count(*)` }).from(feedbacks).where(whereClause),
      db
        .select({ total: sql<number>`count(*)` })
        .from(feedbacks)
        .where(eq(feedbacks.status, 0)),
      db
        .select()
        .from(feedbacks)
        .where(whereClause)
        .orderBy(desc(feedbacks.createTime), desc(feedbacks.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
    ]);

    const total = Number(countRes[0]?.total ?? 0);
    const pendingCount = Number(pendingRes[0]?.total ?? 0);
    const paged = paginate(rows.map(toFeedbackDto), total, query.page, query.pageSize);
    return {
      ...paged,
      data: {
        ...paged.data,
        pendingCount,
      },
    };
  });

  /**
   * PUT /api/admin/feedbacks/:id/handle - 处理反馈（更新状态与处理备注）
   */
  app.put('/feedbacks/:id/handle', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const body = handleBodySchema.parse(request.body);

    const existing = await db
      .select({ id: feedbacks.id })
      .from(feedbacks)
      .where(eq(feedbacks.id, id))
      .limit(1);

    if (!existing[0]) {
      return reply.code(404).send(fail('反馈记录不存在', 404));
    }

    const now = new Date();
    await db
      .update(feedbacks)
      .set({
        status: body.status,
        handleRemark: body.handleRemark ?? null,
        handleTime: now,
        handlerId: request.user.sub,
        updateTime: now,
      })
      .where(eq(feedbacks.id, id));

    return ok(null, '反馈状态已更新');
  });

  /**
   * DELETE /api/admin/feedbacks/:id - 删除反馈记录
   */
  app.delete('/feedbacks/:id', async (request) => {
    const { id } = idParamSchema.parse(request.params);
    await db.delete(feedbacks).where(eq(feedbacks.id, id));
    return ok(null, '反馈已删除');
  });
}
