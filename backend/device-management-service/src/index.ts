import express, { Application } from 'express';
import config from './config';
import logger from './utils/logger';
import db from './database';
import redisService from './services/redis.service';
import deviceRoutes from './routes/device.routes';
import { errorHandler } from './middleware/error.middleware';
import { metricsHandler } from './utils/metrics';

class DeviceManagementService {
  private app: Application;
  private server: any;

  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    // Request logging
    this.app.use((req, res, next) => {
      logger.debug('Incoming request', {
        method: req.method,
        path: req.path,
        query: req.query,
      });
      next();
    });
  }

  private setupRoutes(): void {
    // Health checks
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        service: config.serviceName,
        timestamp: new Date().toISOString(),
        dependencies: {
          database: db.isReady(),
          redis: redisService.isReady(),
        },
      });
    });

    this.app.get('/health/readiness', (req, res) => {
      const ready = db.isReady() && redisService.isReady();
      res.status(ready ? 200 : 503).json({
        status: ready ? 'ready' : 'not ready',
      });
    });

    this.app.get('/health/liveness', (req, res) => {
      res.status(200).json({ status: 'alive' });
    });

    // Metrics
    if (config.metrics.enabled) {
      this.app.get(config.metrics.path, metricsHandler);
    }

    // API routes
    this.app.use('/api/v1', deviceRoutes);
  }

  private setupErrorHandling(): void {
    this.app.use(errorHandler);
  }

  private async connectServices(): Promise<void> {
    try {
      await db.connect();
      // Redis connects automatically
      logger.info('✅ All services connected');
    } catch (error: any) {
      logger.error('❌ Failed to connect services', { error: error.message });
      throw error;
    }
  }

  public async start(): Promise<void> {
    try {
      await this.connectServices();

      this.server = this.app.listen(config.port, () => {
        logger.info(`🚀 ${config.serviceName} started`, {
          port: config.port,
          env: config.nodeEnv,
        });
      });

      this.setupGracefulShutdown();
    } catch (error: any) {
      logger.error('❌ Failed to start service', { error: error.message });
      process.exit(1);
    }
  }

  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received, starting graceful shutdown...`);

      if (this.server) {
        this.server.close(() => logger.info('HTTP server closed'));
      }

      try {
        await db.disconnect();
        await redisService.disconnect();
        logger.info('✅ Graceful shutdown complete');
        process.exit(0);
      } catch (error: any) {
        logger.error('❌ Error during shutdown', { error: error.message });
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled Rejection', { reason });
    });
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception', { error: error.message });
      shutdown('uncaughtException');
    });
  }
}

const service = new DeviceManagementService();
service.start();
