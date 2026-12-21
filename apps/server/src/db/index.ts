import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { sql } from 'drizzle-orm';
import { env } from '../config/env.js';
import * as schema from './schema.js';
import { hashPassword } from '../utils/password.js';

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '+08:00',
  ssl: env.DB_SSL ? { rejectUnauthorized: false } : undefined,
});

export const db = drizzle(pool, { schema, mode: 'default' });

/**
 * 启动时幂等确保 mp_admin_user 存在，并在为空时写入初始管理员账号。
 * 绝不修改任何旧表。
 */
export async function ensureAdminTableAndSeed(): Promise<void> {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS \`mp_admin_user\` (
      \`id\` bigint NOT NULL AUTO_INCREMENT COMMENT '管理员ID',
      \`username\` varchar(64) NOT NULL COMMENT '登录账号',
      \`password_hash\` varchar(255) NOT NULL COMMENT '密码哈希(scrypt)',
      \`nickname\` varchar(64) NOT NULL DEFAULT '管理员' COMMENT '昵称',
      \`status\` tinyint NOT NULL DEFAULT 1 COMMENT '状态 0禁用 1启用',
      \`last_login_at\` datetime DEFAULT NULL COMMENT '最后登录时间',
      \`create_time\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
      \`update_time\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uk_mp_admin_username\` (\`username\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='V2管理后台账号表'
  `);

  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(schema.adminUsers);
  const count = Number(rows[0]?.count ?? 0);

  if (count === 0) {
    const passwordHash = hashPassword(env.ADMIN_INIT_PASSWORD);
    await db.insert(schema.adminUsers).values({
      username: env.ADMIN_INIT_USERNAME,
      passwordHash,
      nickname: env.ADMIN_INIT_NICKNAME,
      status: 1,
      createTime: new Date(),
      updateTime: new Date(),
    });
    console.log(
      `[init] 已自动创建初始管理员账号: username=${env.ADMIN_INIT_USERNAME}（登录后请尽快修改密码）`,
    );
  }

  // 幂等创建站点配置表（首页公告等）
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS \`mp_site_config\` (
      \`config_key\` varchar(64) NOT NULL COMMENT '配置键',
      \`config_value\` text NOT NULL COMMENT '配置值',
      \`update_time\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
      PRIMARY KEY (\`config_key\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='V2站点配置表'
  `);

  await pool.execute(
    `INSERT IGNORE INTO \`mp_site_config\` (\`config_key\`, \`config_value\`) VALUES ('site_notice_enabled', '1'), ('site_notice_text', '防走丢 · 关注公众号「猴子考研」')`,
  );

  // 幂等创建多条公告表 mp_notice
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS \`mp_notice\` (
      \`id\` bigint NOT NULL AUTO_INCREMENT COMMENT '公告ID',
      \`content\` varchar(300) NOT NULL COMMENT '公告文案',
      \`sort\` int NOT NULL DEFAULT 0 COMMENT '排序号（越大越靠前）',
      \`status\` tinyint NOT NULL DEFAULT 1 COMMENT '状态 0停用 1启用',
      \`create_time\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
      \`update_time\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
      PRIMARY KEY (\`id\`),
      KEY \`idx_notice_status_sort\` (\`status\`, \`sort\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='V2首页公告表'
  `);

  // 表为空时自动迁入原配置文案或写入默认首条公告
  const noticeCountRows = await db
    .select({ count: sql<number>`count(*)` })
    .from(schema.notices);
  if (Number(noticeCountRows[0]?.count ?? 0) === 0) {
    const [legacyRows] = await pool.query(
      `SELECT config_value FROM mp_site_config WHERE config_key = 'site_notice_text' LIMIT 1`,
    );
    const firstText =
      (legacyRows as Array<{ config_value?: string }>)[0]?.config_value?.trim() ||
      '防走丢 · 关注公众号「猴子考研」';
    await db.insert(schema.notices).values({
      content: firstText,
      sort: 100,
      status: 1,
      createTime: new Date(),
      updateTime: new Date(),
    });
  }
}
