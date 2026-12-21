import type { FastifyInstance } from 'fastify';
import { and, desc, eq, inArray, like, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import {
  materialCategories,
  materials,
  materialSubjects,
} from '../../db/schema.js';
import { requireAdmin } from '../../plugins/auth.js';
import {
  toMaterialDetail,
  toMaterialListItem,
} from '../../utils/material-mapper.js';
import { fail, ok, paginate } from '../../utils/response.js';

const listQuerySchema = z.object({
  subjectId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  status: z.coerce.number().int().min(0).max(1).optional(),
  isTop: z.coerce.number().int().min(0).max(1).optional(),
  keyword: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(15),
});

const materialBodySchema = z.object({
  title: z.string().trim().min(1, '请输入资料标题').max(255),
  content: z.string().optional().nullable(),
  baiduUrl: z.string().trim().max(1000).optional().nullable(),
  baiduCode: z.string().trim().max(50).optional().nullable(),
  quarkUrl: z.string().trim().max(1000).optional().nullable(),
  quarkCode: z.string().trim().max(50).optional().nullable(),
  linkRemark: z.string().trim().max(500).optional().nullable(),
  coverImage: z.string().trim().max(500).optional().nullable(),
  subjectId: z.coerce.number().int().positive().optional().nullable(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  isTop: z.coerce.number().int().min(0).max(1).default(0),
  sort: z.coerce.number().int().default(0),
  status: z.coerce.number().int().min(0).max(1).default(1),
});

const patchFlagsSchema = z.object({
  status: z.coerce.number().int().min(0).max(1).optional(),
  isTop: z.coerce.number().int().min(0).max(1).optional(),
  sort: z.coerce.number().int().optional(),
});

const batchDeleteSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

async function resolveSubjectAndCategoryNames(
  subjectId?: number | null,
  categoryId?: number | null,
): Promise<{ subjectName: string | null; categoryName: string | null }> {
  const [subRows, catRows] = await Promise.all([
    subjectId
      ? db
          .select({ name: materialSubjects.name })
          .from(materialSubjects)
          .where(eq(materialSubjects.id, subjectId))
          .limit(1)
      : Promise.resolve([]),
    categoryId
      ? db
          .select({ name: materialCategories.name })
          .from(materialCategories)
          .where(eq(materialCategories.id, categoryId))
          .limit(1)
      : Promise.resolve([]),
  ]);

  return {
    subjectName: subRows[0]?.name ?? null,
    categoryName: catRows[0]?.name ?? null,
  };
}

export async function adminMaterialRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAdmin);

  app.get('/materials', async (request) => {
    const { subjectId, categoryId, status, isTop, keyword, page, pageSize } =
      listQuerySchema.parse(request.query);

    const conditions = [];
    if (subjectId) conditions.push(eq(materials.subjectId, subjectId));
    if (categoryId) conditions.push(eq(materials.categoryId, categoryId));
    if (status !== undefined) conditions.push(eq(materials.status, status));
    if (isTop !== undefined) conditions.push(eq(materials.isTop, isTop));
    if (keyword) {
      const pattern = `%${keyword}%`;
      const kwCond = or(
        like(materials.title, pattern),
        like(materialSubjects.name, pattern),
        like(materialCategories.name, pattern),
        like(materials.subject, pattern),
        like(materials.category, pattern),
      );
      if (kwCond) conditions.push(kwCond);
    }

    const whereClause = conditions.length ? and(...conditions) : undefined;

    const [countResult, rows] = await Promise.all([
      db
        .select({ total: sql<number>`count(*)` })
        .from(materials)
        .leftJoin(materialSubjects, eq(materials.subjectId, materialSubjects.id))
        .leftJoin(
          materialCategories,
          eq(materials.categoryId, materialCategories.id),
        )
        .where(whereClause),
      db
        .select({
          id: materials.id,
          title: materials.title,
          content: sql<string | null>`NULL`,
          baiduUrl: materials.baiduUrl,
          baiduCode: materials.baiduCode,
          quarkUrl: materials.quarkUrl,
          quarkCode: materials.quarkCode,
          linkRemark: materials.linkRemark,
          coverImage: materials.coverImage,
          subjectId: materials.subjectId,
          categoryId: materials.categoryId,
          subject: materials.subject,
          category: materials.category,
          isTop: materials.isTop,
          sort: materials.sort,
          status: materials.status,
          createTime: materials.createTime,
          updateTime: materials.updateTime,
          subjectName: materialSubjects.name,
          categoryName: materialCategories.name,
        })
        .from(materials)
        .leftJoin(materialSubjects, eq(materials.subjectId, materialSubjects.id))
        .leftJoin(
          materialCategories,
          eq(materials.categoryId, materialCategories.id),
        )
        .where(whereClause)
        .orderBy(
          desc(materials.isTop),
          desc(materials.sort),
          desc(materials.createTime),
          desc(materials.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const total = Number(countResult[0]?.total ?? 0);
    return paginate(rows.map(toMaterialListItem), total, page, pageSize);
  });

  app.get('/materials/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const rows = await db
      .select({
        id: materials.id,
        title: materials.title,
        content: materials.content,
        baiduUrl: materials.baiduUrl,
        baiduCode: materials.baiduCode,
        quarkUrl: materials.quarkUrl,
        quarkCode: materials.quarkCode,
        linkRemark: materials.linkRemark,
        coverImage: materials.coverImage,
        subjectId: materials.subjectId,
        categoryId: materials.categoryId,
        subject: materials.subject,
        category: materials.category,
        isTop: materials.isTop,
        sort: materials.sort,
        status: materials.status,
        createTime: materials.createTime,
        updateTime: materials.updateTime,
        subjectName: materialSubjects.name,
        categoryName: materialCategories.name,
      })
      .from(materials)
      .leftJoin(materialSubjects, eq(materials.subjectId, materialSubjects.id))
      .leftJoin(
        materialCategories,
        eq(materials.categoryId, materialCategories.id),
      )
      .where(eq(materials.id, id))
      .limit(1);

    if (!rows[0]) {
      return reply.code(404).send(fail('资料不存在', 404));
    }
    return ok(toMaterialDetail(rows[0]));
  });

  app.post('/materials', async (request) => {
    const body = materialBodySchema.parse(request.body);
    const { subjectName, categoryName } = await resolveSubjectAndCategoryNames(
      body.subjectId,
      body.categoryId,
    );
    const now = new Date();

    const [inserted] = await db
      .insert(materials)
      .values({
        title: body.title,
        content: body.content ?? null,
        baiduUrl: body.baiduUrl || null,
        baiduCode: body.baiduCode || null,
        quarkUrl: body.quarkUrl || null,
        quarkCode: body.quarkCode || null,
        linkRemark: body.linkRemark || null,
        coverImage: body.coverImage || null,
        subjectId: body.subjectId ?? null,
        categoryId: body.categoryId ?? null,
        subject: subjectName,
        category: categoryName,
        isTop: body.isTop,
        accessType: 1,
        sort: body.sort,
        status: body.status,
        createTime: now,
        updateTime: now,
      })
      .$returningId();

    return ok({ id: inserted?.id }, '资料创建成功');
  });

  app.put('/materials/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const body = materialBodySchema.parse(request.body);

    const existing = await db
      .select({ id: materials.id })
      .from(materials)
      .where(eq(materials.id, id))
      .limit(1);

    if (!existing[0]) {
      return reply.code(404).send(fail('资料不存在', 404));
    }

    const { subjectName, categoryName } = await resolveSubjectAndCategoryNames(
      body.subjectId,
      body.categoryId,
    );

    await db
      .update(materials)
      .set({
        title: body.title,
        content: body.content ?? null,
        baiduUrl: body.baiduUrl || null,
        baiduCode: body.baiduCode || null,
        quarkUrl: body.quarkUrl || null,
        quarkCode: body.quarkCode || null,
        linkRemark: body.linkRemark || null,
        coverImage: body.coverImage || null,
        subjectId: body.subjectId ?? null,
        categoryId: body.categoryId ?? null,
        subject: subjectName,
        category: categoryName,
        isTop: body.isTop,
        sort: body.sort,
        status: body.status,
        updateTime: new Date(),
      })
      .where(eq(materials.id, id));

    return ok(null, '资料已更新');
  });

  /**
   * PATCH /api/admin/materials/:id/status - 行内快捷切换上下架 / 置顶 / 排序
   */
  app.patch('/materials/:id/status', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const patch = patchFlagsSchema.parse(request.body);

    const updateFields: Record<string, unknown> = { updateTime: new Date() };
    if (patch.status !== undefined) updateFields.status = patch.status;
    if (patch.isTop !== undefined) updateFields.isTop = patch.isTop;
    if (patch.sort !== undefined) updateFields.sort = patch.sort;

    if (Object.keys(updateFields).length === 1) {
      return reply.code(400).send(fail('未提供需要修改的字段'));
    }

    await db.update(materials).set(updateFields).where(eq(materials.id, id));
    return ok(null, '更新成功');
  });

  app.delete('/materials/:id', async (request) => {
    const { id } = idParamSchema.parse(request.params);
    await db.delete(materials).where(eq(materials.id, id));
    return ok(null, '资料已删除');
  });

  app.post('/materials/batch-delete', async (request) => {
    const { ids } = batchDeleteSchema.parse(request.body);
    await db.delete(materials).where(inArray(materials.id, ids));
    return ok({ deleted: ids.length }, '批量删除成功');
  });
}
