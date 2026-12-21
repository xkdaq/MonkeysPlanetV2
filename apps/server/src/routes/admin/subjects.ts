import type { FastifyInstance } from 'fastify';
import { asc, desc, eq, like, and, sql } from 'drizzle-orm';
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

const subjectBodySchema = z.object({
  name: z.string().trim().min(1, '请输入科目名称').max(100),
  code: z.string().trim().max(100).optional(),
  sort: z.coerce.number().int().default(0),
  status: z.coerce.number().int().min(0).max(1).default(1),
});

const listQuerySchema = z.object({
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
  return ascii || `sub_${Date.now().toString(36)}`;
}

export async function adminSubjectRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAdmin);

  app.get('/subjects', async (request) => {
    const query = listQuerySchema.parse(request.query);
    const conditions = [];
    if (query.keyword) {
      conditions.push(like(materialSubjects.name, `%${query.keyword}%`));
    }
    if (query.status !== undefined) {
      conditions.push(eq(materialSubjects.status, query.status));
    }

    const rows = await db
      .select()
      .from(materialSubjects)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(materialSubjects.sort), asc(materialSubjects.id));

    return ok(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        code: r.code,
        sort: r.sort ?? 0,
        status: r.status ?? 1,
        createTime: formatIsoOrNull(r.createTime),
        updateTime: formatIsoOrNull(r.updateTime),
      })),
    );
  });

  app.post('/subjects', async (request, reply) => {
    const body = subjectBodySchema.parse(request.body);
    const code = buildCode(body.name, body.code);
    const now = new Date();

    try {
      const [inserted] = await db
        .insert(materialSubjects)
        .values({
          name: body.name,
          code,
          sort: body.sort,
          status: body.status,
          createTime: now,
          updateTime: now,
        })
        .$returningId();

      return ok({ id: inserted?.id }, '科目创建成功');
    } catch (err: unknown) {
      const mysqlErr = err as { code?: string; cause?: { code?: string } };
      if (mysqlErr.code === 'ER_DUP_ENTRY' || mysqlErr.cause?.code === 'ER_DUP_ENTRY') {
        return reply.code(400).send(fail('科目标识 code 已存在，请更换后重试'));
      }
      throw err;
    }
  });

  app.put('/subjects/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const body = subjectBodySchema.parse(request.body);

    const existing = await db
      .select()
      .from(materialSubjects)
      .where(eq(materialSubjects.id, id))
      .limit(1);

    if (!existing[0]) {
      return reply.code(404).send(fail('科目不存在', 404));
    }

    try {
      await db
        .update(materialSubjects)
        .set({
          name: body.name,
          code: body.code?.trim() ? body.code.trim() : existing[0].code,
          sort: body.sort,
          status: body.status,
          updateTime: new Date(),
        })
        .where(eq(materialSubjects.id, id));

      return ok(null, '科目已更新');
    } catch (err: unknown) {
      const mysqlErr = err as { code?: string; cause?: { code?: string } };
      if (mysqlErr.code === 'ER_DUP_ENTRY' || mysqlErr.cause?.code === 'ER_DUP_ENTRY') {
        return reply.code(400).send(fail('科目标识 code 已存在，请更换后重试'));
      }
      throw err;
    }
  });

  app.delete('/subjects/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);

    const [catCount, matCount] = await Promise.all([
      db
        .select({ total: sql<number>`count(*)` })
        .from(materialCategories)
        .where(eq(materialCategories.subjectId, id)),
      db
        .select({ total: sql<number>`count(*)` })
        .from(materials)
        .where(eq(materials.subjectId, id)),
    ]);

    if (Number(catCount[0]?.total ?? 0) > 0) {
      return reply.code(400).send(fail('该科目下仍有二级分类，请先移除分类后再删除'));
    }
    if (Number(matCount[0]?.total ?? 0) > 0) {
      return reply.code(400).send(fail('该科目下仍有关联资料，请先转移或删除资料'));
    }

    await db.delete(materialSubjects).where(eq(materialSubjects.id, id));
    return ok(null, '科目已删除');
  });
}
