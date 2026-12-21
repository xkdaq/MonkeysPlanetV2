import { buildApp } from './app.js';
import { env } from './config/env.js';
import { ensureAdminTableAndSeed, pool } from './db/index.js';

async function main() {
  const app = await buildApp();

  if (!env.DEMO_MODE) {
    try {
      await ensureAdminTableAndSeed();
    } catch (err) {
      app.log.error(
        { err },
        '数据库连接或初始化 mp_admin_user 失败，请检查 apps/server/.env 配置',
      );
      process.exit(1);
    }
  }

  await app.listen({ host: env.HOST, port: env.PORT });
  app.log.info(`🚀 MonkeysPlanet V2 Server listening on http://${env.HOST}:${env.PORT}`);

  const shutdown = async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
