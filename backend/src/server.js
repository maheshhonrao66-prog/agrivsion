const app = require('./app');
const config = require('./config');
const db = require('./db');
const marketService = require('./services/marketService');
const geocodingService = require('./services/geocodingService');
const mlClient = require('./services/mlClient');

async function startServer() {
  try {
    await db.initDb();

    const server = app.listen(config.port, () => {
      console.log(`[AgriVision] Backend API listening on port ${config.port} (${config.env}).`);
      console.log(`[AgriVision] Swagger: http://localhost:${config.port}/api-docs`);
    });

    // On free hosting the ML service sleeps too: start waking it now, while the user's first
    // page loads, instead of on the first prediction.
    if (config.isProduction) {
      mlClient.get('/health', 90000).catch(() => {});
    }

    marketService.startBackgroundRefresh();
    // Farms saved before location lookup existed get coordinates from their village/district.
    setTimeout(() => {
      geocodingService.backfillMissingFarms().catch((err) => console.warn('[Geocoding] Backfill failed:', err.message));
    }, 3000).unref();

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
