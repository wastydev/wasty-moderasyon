/**
 * @file ecosystem.config.cjs
 * @description Production-ready PM2 configuration file for VPS deployment.
 * Run with: pm2 start ecosystem.config.cjs
 */

module.exports = {
  apps: [
    {
      name: 'moderasyon-bot',
      script: 'src/index.js',
      // Use the directory this config file lives in, so pm2 can be started
      // from anywhere without editing the path
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_restarts: 10,
      min_uptime: '10s',
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'development',
      },
      env_production: {
        NODE_ENV: 'production',
      },
      error_file: 'logs/err.log',
      out_file: 'logs/out.log',
      log_file: 'logs/combined.log',
      time: true,
    },
  ],
};