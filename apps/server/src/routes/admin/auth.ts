import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import { adminUsers } from '../../db/schema.js';
import { requireAdmin } from '../../plugins/auth.js';
import { formatIsoOrNull } from '../../utils/date.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { fail, ok } from '../../utils/response.js';

const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入账号').max(64),
  password: z.string().min(1, '请输入密码').max(128),
});

const changePasswordSchema = z.object({
  oldPassword: z.string().min(1, '请输入原密码'),
  newPassword: z.string().min(6, '新密码至少 6 位').max(128),
});

export async function adminAuthRoutes(app: FastifyInstance): Promise<void> {
  /**
   * POST /api/admin/auth/login
   */
  app.post(
    '/auth/login',
    {
      config: {
        rateLimit: {
          max: 15,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      const { username, password } = loginSchema.parse(request.body);

      const rows = await db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.username, username))
        .limit(1);

      const user = rows[0];
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return reply.code(401).send(fail('账号或密码错误', 401));
      }
      if (user.status !== 1) {
        return reply.code(403).send(fail('该管理员账号已被禁用', 403));
      }

      const now = new Date();
      await db
        .update(adminUsers)
        .set({ lastLoginAt: now, updateTime: now })
        .where(eq(adminUsers.id, user.id));

      const token = app.jwt.sign({
        sub: user.id,
        username: user.username,
      });

      return ok({
        token,
        user: {
          id: user.id,
          username: user.username,
          nickname: user.nickname,
          lastLoginAt: formatIsoOrNull(now),
        },
      });
    },
  );

  /**
   * GET /api/admin/auth/me
   */
  app.get('/auth/me', { preHandler: [requireAdmin] }, async (request, reply) => {
    const rows = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, request.user.sub))
      .limit(1);

    const user = rows[0];
    if (!user) {
      return reply.code(401).send(fail('管理员账号不存在', 401));
    }

    return ok({
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      lastLoginAt: formatIsoOrNull(user.lastLoginAt),
    });
  });

  /**
   * PUT /api/admin/auth/password
   */
  app.put(
    '/auth/password',
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const { oldPassword, newPassword } = changePasswordSchema.parse(
        request.body,
      );

      const rows = await db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.id, request.user.sub))
        .limit(1);

      const user = rows[0];
      if (!user) {
        return reply.code(401).send(fail('管理员账号不存在', 401));
      }
      if (!verifyPassword(oldPassword, user.passwordHash)) {
        return reply.code(400).send(fail('原密码不正确', 400));
      }

      await db
        .update(adminUsers)
        .set({
          passwordHash: hashPassword(newPassword),
          updateTime: new Date(),
        })
        .where(eq(adminUsers.id, user.id));

      return ok(null, '密码修改成功');
    },
  );
}
