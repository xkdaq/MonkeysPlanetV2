import type { FastifyInstance } from 'fastify';
import type { NoticeItemDTO, SiteNoticeDTO } from '@mp/shared';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import { notices } from '../../db/schema.js';
import { requireAdmin } from '../../plugins/auth.js';
import { formatIsoOrNull } from '../../utils/date.js';
import { fail, ok } from '../../utils/response.js';

const noticeBodySchema = z.object({
  content: z.string().trim().min(1, '请输入公告文案').max(300, '公告内容最多 300 字'),
  sort: z.coerce.number().int().default(0),
  status: z.coerce.number().int().min(0).max(1).default(1),
});

const patchNoticeSchema = z.object({
  status: z.coerce.number().int().min(0).max(1).optional(),
  sort: z.coerce.number().int().optional(),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

function toNoticeDto(row: typeof notices.$inferSelect): NoticeItemDTO {
  return {
    id: row.id,
    content: row.content,
    sort: row.sort ?? 0,
    status: row.status ?? 1,
    createTime: formatIsoOrNull(row.createTime),
    updateTime: formatIsoOrNull(row.updateTime),
  };
}

export async function loadActiveNotices(): Promise<NoticeItemDTO[]> {
  const rows = await db
    .select()
    .from(notices)
    .where(eq(notices.status, 1))
    .orderBy(desc(notices.sort), desc(notices.id));
  return rows.map(toNoticeDto);
}

export async function loadSiteNotice(): Promise<SiteNoticeDTO> {
  const active = await loadActiveNotices();
  return {
    enabled: active.length > 0,
    content: active[0]?.content ?? '',
  };
}

export async function adminNoticeRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAdmin);

  /**
   * GET /api/admin/notices - 查询全部公告列表（按 sort 降序）
   */
  app.get('/notices', async () => {
    const rows = await db
      .select()
      .from(notices)
      .orderBy(desc(notices.sort), desc(notices.id));
    return ok(rows.map(toNoticeDto));
  });

  /**
   * POST /api/admin/notices - 新增公告
   */
  app.post('/notices', async (request) => {
    const body = noticeBodySchema.parse(request.body);
    const now = new Date();
    const [inserted] = await db
      .insert(notices)
      .values({
        content: body.content,
        sort: body.sort,
        status: body.status,
        createTime: now,
        updateTime: now,
      })
      .$returningId();

    return ok({ id: inserted?.id }, '公告创建成功');
  });

  /**
   * PUT /api/admin/notices/:id - 编辑公告
   */
  app.put('/notices/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const body = noticeBodySchema.parse(request.body);

    const existing = await db
      .select({ id: notices.id })
      .from(notices)
      .where(eq(notices.id, id))
      .limit(1);

    if (!existing[0]) {
      return reply.code(404).send(fail('公告不存在', 404));
    }

    await db
      .update(notices)
      .set({
        content: body.content,
        sort: body.sort,
        status: body.status,
        updateTime: new Date(),
      })
      .where(eq(notices.id, id));

    return ok(null, '公告已更新');
  });

  /**
   * PATCH /api/admin/notices/:id/status - 快捷切换启用/停用或排序
   */
  app.patch('/notices/:id/status', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const body = patchNoticeSchema.parse(request.body);

    const updateFields: Record<string, unknown> = { updateTime: new Date() };
    if (body.status !== undefined) updateFields.status = body.status;
    if (body.sort !== undefined) updateFields.sort = body.sort;

    if (Object.keys(updateFields).length === 1) {
      return reply.code(400).send(fail('未提供需要修改的字段'));
    }

    await db.update(notices).set(updateFields).where(eq(notices.id, id));
    return ok(null, '更新成功');
  });

  /**
   * DELETE /api/admin/notices/:id - 删除公告
   */
  app.delete('/notices/:id', async (request) => {
    const { id } = idParamSchema.parse(request.params);
    await db.delete(notices).where(eq(notices.id, id));
    return ok(null, '公告已删除');
  });
}
