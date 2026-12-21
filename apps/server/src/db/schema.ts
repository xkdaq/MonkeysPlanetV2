import {
  bigint,
  date,
  datetime,
  int,
  longtext,
  mysqlTable,
  tinyint,
  varchar,
} from 'drizzle-orm/mysql-core';

/**
 * 复用现有表：t_material_subject（资料科目表）
 */
export const materialSubjects = mysqlTable('t_material_subject', {
  id: bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  name: varchar('name', { length: 100 }).notNull(),
  code: varchar('code', { length: 100 }).notNull(),
  sort: int('sort').default(0),
  status: tinyint('status').default(1),
  createTime: datetime('create_time', { mode: 'date' }),
  updateTime: datetime('update_time', { mode: 'date' }),
});

/**
 * 复用现有表：t_material_category_config（资料二级分类表）
 */
export const materialCategories = mysqlTable('t_material_category_config', {
  id: bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  subjectId: bigint('subject_id', { mode: 'number' }).notNull(),
  name: varchar('name', { length: 100 }).notNull(),
  code: varchar('code', { length: 100 }).notNull(),
  sort: int('sort').default(0),
  status: tinyint('status').default(1),
  createTime: datetime('create_time', { mode: 'date' }),
  updateTime: datetime('update_time', { mode: 'date' }),
});

/**
 * 复用现有表：t_material（网盘资料表）
 */
export const materials = mysqlTable('t_material', {
  id: bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  content: longtext('content'),
  baiduUrl: varchar('baidu_url', { length: 1000 }),
  baiduCode: varchar('baidu_code', { length: 50 }),
  quarkUrl: varchar('quark_url', { length: 1000 }),
  quarkCode: varchar('quark_code', { length: 50 }),
  linkRemark: varchar('link_remark', { length: 500 }),
  coverImage: varchar('cover_image', { length: 500 }),
  subjectId: bigint('subject_id', { mode: 'number' }),
  categoryId: bigint('category_id', { mode: 'number' }),
  subject: varchar('subject', { length: 100 }),
  category: varchar('category', { length: 100 }),
  isTop: int('is_top').default(0),
  accessType: int('access_type').default(1),
  sort: int('sort').default(0),
  status: int('status').default(1),
  createTime: datetime('create_time', { mode: 'date' }),
  updateTime: datetime('update_time', { mode: 'date' }),
});

/**
 * 复用现有表：h5_visit_log（多端访问统计日志表）
 */
export const visitLogs = mysqlTable('h5_visit_log', {
  id: bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  eventType: varchar('event_type', { length: 30 }).notNull(),
  clientType: varchar('client_type', { length: 10 }).default('h5'),
  materialId: bigint('material_id', { mode: 'number' }),
  materialTitle: varchar('material_title', { length: 200 }),
  pagePath: varchar('page_path', { length: 500 }),
  referer: varchar('referer', { length: 500 }),
  ip: varchar('ip', { length: 128 }),
  userAgent: varchar('user_agent', { length: 1000 }),
  visitDate: date('visit_date', { mode: 'string' }).notNull(),
  createTime: datetime('create_time', { mode: 'date' }),
});

/**
 * V2 新增独立管理台账号表：mp_admin_user
 * 与历史 sys_user 和未来 C 端 mp_user 彻底解耦
 */
export const adminUsers = mysqlTable('mp_admin_user', {
  id: bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  username: varchar('username', { length: 64 }).notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  nickname: varchar('nickname', { length: 64 }).notNull().default('管理员'),
  status: tinyint('status').notNull().default(1),
  lastLoginAt: datetime('last_login_at', { mode: 'date' }),
  createTime: datetime('create_time', { mode: 'date' }),
  updateTime: datetime('update_time', { mode: 'date' }),
});

/**
 * V2 站点配置表：mp_site_config（存储轻量站点配置）
 */
export const siteConfigs = mysqlTable('mp_site_config', {
  configKey: varchar('config_key', { length: 64 }).primaryKey(),
  configValue: longtext('config_value').notNull(),
  updateTime: datetime('update_time', { mode: 'date' }),
});

/**
 * V2 多条公告表：mp_notice（支持多条公告、排序、启停与前端轮播）
 */
export const notices = mysqlTable('mp_notice', {
  id: bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  content: varchar('content', { length: 300 }).notNull(),
  sort: int('sort').notNull().default(0),
  status: tinyint('status').notNull().default(1),
  createTime: datetime('create_time', { mode: 'date' }),
  updateTime: datetime('update_time', { mode: 'date' }),
});

/**
 * 复用原有问题反馈表：sys_feedback（保留所有历史反馈数据）
 */
export const feedbacks = mysqlTable('sys_feedback', {
  id: bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  userId: bigint('user_id', { mode: 'number' }),
  nickname: varchar('nickname', { length: 100 }),
  contact: varchar('contact', { length: 100 }),
  feedbackType: tinyint('feedback_type').notNull().default(1),
  source: varchar('source', { length: 20 }).default('h5'),
  title: varchar('title', { length: 200 }).notNull(),
  content: longtext('content').notNull(),
  images: varchar('images', { length: 1000 }),
  status: tinyint('status').default(0),
  handleRemark: longtext('handle_remark'),
  handleTime: datetime('handle_time', { mode: 'date' }),
  handlerId: bigint('handler_id', { mode: 'number' }),
  createTime: datetime('create_time', { mode: 'date' }),
  updateTime: datetime('update_time', { mode: 'date' }),
});
