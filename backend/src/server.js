const app = require('./app');
const config = require('./config');
const db = require('./db');

async function startServer() {
  try {
    // Initialize database (PostgreSQL with embedded store fallback)
    await db.initDb();

    const server = app.listen(config.port, () => {
      console.log(`[AgriVision] Backend API server running on port ${config.port} in ${config.env} mode.`);
      console.log(`[AgriVision] Swagger Documentation: http://localhost:${config.port}/api-docs`);
      console.log(`[AgriVision] Health Check: http://localhost:${config.port}/health`);
    });

    // Graceful shutdown
    const shutdown = async () => {
      console.log('[AgriVision] Gracefully terminating backend server...');
      server.close(() => {
        console.log('[AgriVision] Server closed.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    console.error('[AgriVision] Failed to start backend server:', err);
    process.exit(1);
  }
}

startServer();
