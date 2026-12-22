import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().default('project'),
  DB_SSL: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),

  DEMO_MODE: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),

  JWT_SECRET: z.string().min(16).default('monkeys-planet-v2-dev-jwt-secret-key'),
  JWT_EXPIRES_IN: z.string().default('7d'),

  ADMIN_INIT_USERNAME: z.string().default('admin'),
  ADMIN_INIT_PASSWORD: z.string().default('admin123456'),
  ADMIN_INIT_NICKNAME: z.string().default('管理员'),

  UPLOAD_DIR: z.string().default('./uploads'),
  UPLOAD_PUBLIC_PREFIX: z.string().default('/profile/upload'),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().positive().default(5),

  CORS_ORIGIN: z.string().default('*'),

  // 和风天气代理配置（兼容已上线 iOS 天气 App，密钥仅放本地/生产 .env）
  QWEATHER_BASE_URL: z.string().default(''),
  QWEATHER_API_KEY: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  UPLOAD_DIR_ABS: path.resolve(process.cwd(), parsed.data.UPLOAD_DIR),
  UPLOAD_PUBLIC_PREFIX_CLEAN: parsed.data.UPLOAD_PUBLIC_PREFIX.replace(/\/+$/, ''),
};
