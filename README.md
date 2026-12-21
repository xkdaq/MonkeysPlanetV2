# 猴哥星球 MonkeysPlanet V2

全新重构版本：**Node.js (Fastify + Drizzle ORM) + Vue 3 管理后台 + 微信 H5 + 轻量小程序**，采用「克莱因极简配色 + 星轨行星 Logo + 布局 B 置顶精选横滑」统一视觉体系。

## 目录结构

```text
MonkeysPlanetV2/
├── packages/shared/   # 共享类型定义与设计令牌 (tokens.css)
├── apps/server/       # Node.js 后端 API（复用现有 MySQL）
├── apps/admin/        # Vue 3 + ECharts 管理后台（数据看板 + 资料/科目/分类管理）
├── apps/h5/           # 微信 H5 资料库（布局 B：上方 4~6 置顶精选横滑 + 下方资源流）
└── apps/mini/         # 轻量原生微信小程序（与 H5 同视觉与 API，无多余模块）
```

## 快速启动

### 1. 安装依赖

```bash
npm install
npm run build:shared
```

### 2. 配置数据库连接

复制环境变量模板并填入你现有的 MySQL 连接信息（复用 `t_material`、`t_material_subject`、`t_material_category_config`、`h5_visit_log`，所有历史表保留不动）：

```bash
cp apps/server/.env.example apps/server/.env
```

> 首次启动 `server` 时会自动幂等创建独立管理台账号表 `mp_admin_user`，并在表为空时按 `.env` 中的 `ADMIN_INIT_USERNAME` / `ADMIN_INIT_PASSWORD` 写入初始管理员账号。

### 3. 本地开发

分别在不同终端启动（或按需启动）：

```bash
npm run dev:server   # 后端 API: http://127.0.0.1:3000
npm run dev:admin    # 管理后台: http://127.0.0.1:5174/admin/
npm run dev:h5       # 微信 H5:  http://127.0.0.1:5173/
```

小程序直接用微信开发者工具打开 `apps/mini`，在 `apps/mini/utils/config.js` 中按需配置 `BASE_URL`。

## 生产构建与部署参考

```bash
npm run build
```

Nginx 反代参考：

```nginx
# 1. Node.js 后端接口与历史封面图
location /api/ {
    proxy_pass http://127.0.0.1:3000/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}

location /profile/upload/ {
    alias /home/ruoyi/uploadPath/upload/;
}

# 2. 管理后台 (apps/admin/dist)
location /admin/ {
    alias /data/www/monkeys-planet-v2/admin/;
    try_files $uri $uri/ /admin/index.html;
}

# 3. 微信 H5 资料库 (apps/h5/dist)
location / {
    root /data/www/monkeys-planet-v2/h5;
    try_files $uri $uri/ /index.html;
}
```
