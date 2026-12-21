module.exports = {
  apps: [
    {
      name: 'monkeys-planet-v2',
      cwd: '/www/server/node/monkeys-planet-v2/apps/server',
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
      },
      out_file: '/www/wwwlogs/monkeys-planet-v2.out.log',
      error_file: '/www/wwwlogs/monkeys-planet-v2.err.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
