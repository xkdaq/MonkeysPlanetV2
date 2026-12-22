import fs from 'node:fs';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { pool } from './db/index.js';
import { adminAuthRoutes } from './routes/admin/auth.js';
import { adminCategoryRoutes } from './routes/admin/categories.js';
import { adminFeedbackRoutes, publicFeedbackRoutes } from './routes/admin/feedback.js';
import { adminMaterialRoutes } from './routes/admin/materials.js';
import { adminNoticeRoutes } from './routes/admin/notice.js';
import { adminStatsRoutes } from './routes/admin/stats.js';
import { adminSubjectRoutes } from './routes/admin/subjects.js';
import { adminSupportRoutes } from './routes/admin/support.js';
import { adminUploadRoutes } from './routes/admin/upload.js';
import { registerDemoRoutes } from './routes/demo.js';
import { publicMaterialRoutes } from './routes/public/materials.js';
import { publicVisitRoutes } from './routes/public/visits.js';
import { publicWeatherRoutes } from './routes/public/weather.js';
import { fail, ok } from './utils/response.js';

export async function buildApp() {
  const app = Fastify({
    logger:
      env.NODE_ENV === 'development'
        ? { level: 'info' }
        : { level: 'warn' },
    trustProxy: true,
  });

  // 确保上传目录存在
  fs.mkdirSync(env.UPLOAD_DIR_ABS, { recursive: true });

  await app.register(cors, {
    origin:
      env.CORS_ORIGIN === '*'
        ? true
        : env.CORS_ORIGIN.split(',').map((s) => s.trim()),
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
  });

  await app.register(jwt, {
    secret: env.JWT_SECRET,
    sign: { expiresIn: env.JWT_EXPIRES_IN },
  });

  await app.register(multipart, {
    limits: {
      fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
      files: 1,
    },
  });

  await app.register(fastifyStatic, {
    root: env.UPLOAD_DIR_ABS,
    prefix: `${env.UPLOAD_PUBLIC_PREFIX_CLEAN}/`,
    decorateReply: false,
  });

  // 统一错误处理
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      const firstMsg = error.issues[0]?.message || '请求参数校验失败';
      return reply.code(400).send(fail(firstMsg, 400));
    }

    const statusCode =
      typeof (error as { statusCode?: number }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;

    if (statusCode >= 500) {
      app.log.error({ err: error }, 'Unhandled server error');
      return reply.code(500).send(fail('服务器内部错误', 500));
    }

    return reply
      .code(statusCode)
      .send(fail(error instanceof Error ? error.message : '请求失败', statusCode));
  });

  // 健康检查
  app.get('/health', async () => {
    if (!env.DEMO_MODE) {
      await pool.query('SELECT 1');
    }
    return ok({
      service: 'monkeys-planet-v2-server',
      status: 'up',
      demoMode: env.DEMO_MODE,
      time: new Date().toISOString(),
    });
  });

  // 兼容已上线 iOS 天气 App 代理接口（无论是否 DEMO_MODE 均可用）
  await app.register(publicWeatherRoutes, { prefix: '/api/weather' });

  if (env.DEMO_MODE) {
    app.log.warn('⚠️  当前以 DEMO_MODE=true 演示模式运行（内存演示数据，未直连 MySQL）');
    await registerDemoRoutes(app);
    return app;
  }

  // C 端公开接口（微信 H5 & 小程序共用）
  await app.register(publicMaterialRoutes, { prefix: '/api/v1' });
  await app.register(publicVisitRoutes, { prefix: '/api/v1' });
  await app.register(publicFeedbackRoutes, { prefix: '/api/v1' });

  // 管理后台接口（JWT 鉴权）
  await app.register(adminAuthRoutes, { prefix: '/api/admin' });
  await app.register(adminSubjectRoutes, { prefix: '/api/admin' });
  await app.register(adminCategoryRoutes, { prefix: '/api/admin' });
  await app.register(adminMaterialRoutes, { prefix: '/api/admin' });
  await app.register(adminNoticeRoutes, { prefix: '/api/admin' });
  await app.register(adminFeedbackRoutes, { prefix: '/api/admin' });
  await app.register(adminSupportRoutes, { prefix: '/api/admin' });
  await app.register(adminUploadRoutes, { prefix: '/api/admin' });
  await app.register(adminStatsRoutes, { prefix: '/api/admin' });

  return app;
}
