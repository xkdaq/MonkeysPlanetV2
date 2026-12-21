import type { FastifyInstance } from 'fastify';
import { and, asc, desc, eq, like, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import {
  materialCategories,
  materials,
  materialSubjects,
} from '../../db/schema.js';
import { requireAdmin } from '../../plugins/auth.js';
import { formatIsoOrNull } from '../../utils/date.js';
import { fail, ok } from '../../utils/response.js';

const categoryBodySchema = z.object({
  subjectId: z.coerce.number().int().positive('请选择所属科目'),
  name: z.string().trim().min(1, '请输入分类名称').max(100),
  code: z.string().trim().max(100).optional(),
  sort: z.coerce.number().int().default(0),
  status: z.coerce.number().int().min(0).max(1).default(1),
});

const listQuerySchema = z.object({
  subjectId: z.coerce.number().int().positive().optional(),
  keyword: z.string().trim().optional(),
  status: z.coerce.number().int().min(0).max(1).optional(),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

function buildCode(name: string, explicit?: string): string {
  if (explicit && explicit.trim()) return explicit.trim();
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return ascii || `cat_${Date.now().toString(36)}`;
}

export async function adminCategoryRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAdmin);

  app.get('/categories', async (request) => {
    const query = listQuerySchema.parse(request.query);
    const conditions = [];
    if (query.subjectId) {
      conditions.push(eq(materialCategories.subjectId, query.subjectId));
    }
    if (query.keyword) {
      conditions.push(like(materialCategories.name, `%${query.keyword}%`));
    }
    if (query.status !== undefined) {
      conditions.push(eq(materialCategories.status, query.status));
    }

    const rows = await db
      .select({
        id: materialCategories.id,
        subjectId: materialCategories.subjectId,
        subjectName: materialSubjects.name,
        name: materialCategories.name,
        code: materialCategories.code,
        sort: materialCategories.sort,
        status: materialCategories.status,
        createTime: materialCategories.createTime,
        updateTime: materialCategories.updateTime,
      })
      .from(materialCategories)
      .leftJoin(
        materialSubjects,
        eq(materialCategories.subjectId, materialSubjects.id),
      )
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(materialCategories.sort), asc(materialCategories.id));

    return ok(
      rows.map((r) => ({
        id: r.id,
        subjectId: r.subjectId,
        subjectName: r.subjectName ?? null,
        name: r.name,
        code: r.code,
        sort: r.sort ?? 0,
        status: r.status ?? 1,
        createTime: formatIsoOrNull(r.createTime),
        updateTime: formatIsoOrNull(r.updateTime),
      })),
    );
  });

  app.post('/categories', async (request, reply) => {
    const body = categoryBodySchema.parse(request.body);
    const code = buildCode(body.name, body.code);
    const now = new Date();

    try {
      const [inserted] = await db
        .insert(materialCategories)
        .values({
          subjectId: body.subjectId,
          name: body.name,
          code,
          sort: body.sort,
          status: body.status,
          createTime: now,
          updateTime: now,
        })
        .$returningId();

      return ok({ id: inserted?.id }, '分类创建成功');
    } catch (err: unknown) {
      const mysqlErr = err as { code?: string; cause?: { code?: string } };
      if (mysqlErr.code === 'ER_DUP_ENTRY' || mysqlErr.cause?.code === 'ER_DUP_ENTRY') {
        return reply.code(400).send(fail('该科目下分类标识 code 已存在'));
      }
      throw err;
    }
  });

  app.put('/categories/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const body = categoryBodySchema.parse(request.body);

    const existing = await db
      .select()
      .from(materialCategories)
      .where(eq(materialCategories.id, id))
      .limit(1);

    if (!existing[0]) {
      return reply.code(404).send(fail('分类不存在', 404));
    }

    try {
      await db
        .update(materialCategories)
        .set({
          subjectId: body.subjectId,
          name: body.name,
          code: body.code?.trim() ? body.code.trim() : existing[0].code,
          sort: body.sort,
          status: body.status,
          updateTime: new Date(),
        })
        .where(eq(materialCategories.id, id));

      return ok(null, '分类已更新');
    } catch (err: unknown) {
      const mysqlErr = err as { code?: string; cause?: { code?: string } };
      if (mysqlErr.code === 'ER_DUP_ENTRY' || mysqlErr.cause?.code === 'ER_DUP_ENTRY') {
        return reply.code(400).send(fail('该科目下分类标识 code 已存在'));
      }
      throw err;
    }
  });

  app.delete('/categories/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);

    const matCount = await db
      .select({ total: sql<number>`count(*)` })
      .from(materials)
      .where(eq(materials.categoryId, id));

    if (Number(matCount[0]?.total ?? 0) > 0) {
      return reply.code(400).send(fail('该分类下仍有关联资料，请先转移或删除资料'));
    }

    await db.delete(materialCategories).where(eq(materialCategories.id, id));
    return ok(null, '分类已删除');
  });
}
