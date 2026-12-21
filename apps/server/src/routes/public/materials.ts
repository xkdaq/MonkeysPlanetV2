import type { FastifyInstance } from 'fastify';
import { and, asc, desc, eq, like, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import {
  materialCategories,
  materials,
  materialSubjects,
} from '../../db/schema.js';
import { formatIsoOrNull } from '../../utils/date.js';
import {
  toMaterialDetail,
  toMaterialListItem,
} from '../../utils/material-mapper.js';
import { fail, ok, paginate } from '../../utils/response.js';
import { loadActiveNotices, loadSiteNotice } from '../admin/notice.js';
import { loadSupportConfig } from '../admin/support.js';

const categoriesQuerySchema = z.object({
  subjectId: z.coerce.number().int().positive().optional(),
});

const materialListQuerySchema = z.object({
  subjectId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  isTop: z.coerce.number().int().min(0).max(1).optional(),
  keyword: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export async function publicMaterialRoutes(app: FastifyInstance): Promise<void> {
  /**
   * GET /api/v1/notices - 获取所有启用公告（按排序号降序，供前端轮播）
   */
  app.get('/notices', async () => {
    const list = await loadActiveNotices();
    return ok(list);
  });

  /**
   * GET /api/v1/notice - 兼容单条公告查询
   */
  app.get('/notice', async () => {
    const notice = await loadSiteNotice();
    return ok(notice);
  });

  /**
   * GET /api/v1/support - 获取客服配置信息
   */
  app.get('/support', async () => {
    const cfg = await loadSupportConfig();
    return ok(cfg);
  });

  /**
   * GET /api/v1/subjects - 获取启用科目列表
   */
  app.get('/subjects', async () => {
    const rows = await db
      .select()
      .from(materialSubjects)
      .where(eq(materialSubjects.status, 1))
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

  /**
   * GET /api/v1/categories - 获取启用二级分类列表（支持 subjectId 筛选）
   */
  app.get('/categories', async (request) => {
    const query = categoriesQuerySchema.parse(request.query);
    const conditions = [eq(materialCategories.status, 1)];
    if (query.subjectId) {
      conditions.push(eq(materialCategories.subjectId, query.subjectId));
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
      .where(and(...conditions))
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

  /**
   * GET /api/v1/materials - 获取启用资料分页列表（不含大字段 content）
   */
  app.get('/materials', async (request) => {
    const { subjectId, categoryId, isTop, keyword, page, pageSize } =
      materialListQuerySchema.parse(request.query);

    const conditions = [eq(materials.status, 1)];
    if (subjectId) {
      conditions.push(eq(materials.subjectId, subjectId));
    }
    if (categoryId) {
      conditions.push(eq(materials.categoryId, categoryId));
    }
    if (isTop !== undefined) {
      conditions.push(eq(materials.isTop, isTop));
    }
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

    const whereClause = and(...conditions);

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

  /**
   * GET /api/v1/materials/:id - 获取资料详情
   */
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
      .where(and(eq(materials.id, id), eq(materials.status, 1)))
      .limit(1);

    const row = rows[0];
    if (!row) {
      return reply.code(404).send(fail('资料不存在或已下架', 404));
    }

    return ok(toMaterialDetail(row));
  });
}
