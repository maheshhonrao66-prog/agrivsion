const app = require('./app');
const config = require('./config');
const db = require('./db');
const marketService = require('./services/marketService');

async function startServer() {
  try {
    await db.initDb();

    const server = app.listen(config.port, () => {
      console.log(`[AgriVision] Backend API listening on port ${config.port} (${config.env}).`);
      console.log(`[AgriVision] Swagger: http://localhost:${config.port}/api-docs`);
    });

    marketService.startBackgroundRefresh();

    let shuttingDown = false;
    const shutdown = async (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[AgriVision] ${signal} received, shutting down...`);
      marketService.stopBackgroundRefresh();
      server.close(async () => {
        await db.close();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error('[AgriVision] Failed to start backend server:', err);
    process.exit(1);
  }
}

startServer();
