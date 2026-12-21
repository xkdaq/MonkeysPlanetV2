-- ============================================================================
-- MonkeysPlanet V2 数据库增量初始化脚本
-- 说明：
--   1. 完全复用现有 t_material / t_material_subject / t_material_category_config / h5_visit_log
--   2. 所有历史旧表（mp_user、sys_feedback、exam_*、t_study_note*、t_wheel_* 等）保留不动
--   3. 仅新建独立管理台账号表 mp_admin_user，并可选为统计日志补充复合索引
-- ============================================================================

CREATE TABLE IF NOT EXISTS `mp_admin_user` (
  `id` bigint NOT NULL AUTO_INCREMENT COMMENT '管理员ID',
  `username` varchar(64) NOT NULL COMMENT '登录账号',
  `password_hash` varchar(255) NOT NULL COMMENT '密码哈希(scrypt)',
  `nickname` varchar(64) NOT NULL DEFAULT '管理员' COMMENT '昵称',
  `status` tinyint NOT NULL DEFAULT 1 COMMENT '状态 0禁用 1启用',
  `last_login_at` datetime DEFAULT NULL COMMENT '最后登录时间',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_mp_admin_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='V2管理后台账号表';

-- 可选：给 h5_visit_log 补充复合索引以加速多端统计面板查询（若已存在可忽略）
-- ALTER TABLE `h5_visit_log`
--   ADD INDEX `idx_visit_date_client_event` (`visit_date`, `client_type`, `event_type`);
