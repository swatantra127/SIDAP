import express, { Application } from 'express';
import cron from 'node-cron';
import config from './config';
import logger from './utils/logger';
import mongodbService from './services/mongodb.service';
import s3Service from './services/s3.service';
import archivalService from './services/archival.service';
import { metricsHandler } from './utils/metrics';

class ArchivalServiceApp {
  private app: Application;
  private server: any;
  private archiveJob: cron.ScheduledTask | null = null;

  constructor() {
    this.app = express();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    // Health checks
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        service: config.serviceName,
        timestamp: new Date().toISOString(),
        dependencies: {
          mongodb: mongodbService.isReady(),
          s3: s3Service.isReady(),
        },
      });
    });

    this.app.get('/health/readiness', (req, res) => {
      const ready = mongodbService.isReady() && s3Service.isReady();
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

    // Manual trigger endpoint
    this.app.post('/api/v1/archive/trigger', async (req, res) => {
      try {
        logger.info('Manual archival triggered');
        // Run in background
        archivalService.runArchivalJob().catch((err) => {
          logger.error('Manual archival failed', { error: err.message });
        });
        res.json({ message: 'Archival job started' });
      } catch (error: any) {
        res.status(500).json({ error: error.message });
      }
    });
  }

  private async connectServices(): Promise<void> {
    try {
      await mongodbService.connect();
      await s3Service.connect();
      logger.info('✅ All services connected');
    } catch (error: any) {
      logger.error('❌ Failed to connect services', { error: error.message });
      throw error;
    }
  }

  private setupScheduledJobs(): void {
    // Archive job
    this.archiveJob = cron.schedule(config.schedule.archive, () => {
      logger.info('⏰ Scheduled archival job triggered');
      archivalService.runArchivalJob().catch((err) => {
        logger.error('Scheduled archival failed', { error: err.message });
      });
    });

    logger.info('📅 Scheduled jobs configured', {
      archive: config.schedule.archive,
    });
  }

  public async start(): Promise<void> {
    try {
      await this.connectServices();
      this.setupScheduledJobs();

      this.server = this.app.listen(config.port, () => {
        logger.info(`🚀 ${config.serviceName} started`, {
          port: config.port,
          env: config.nodeEnv,
          rawRetention: config.archival.rawDataRetentionDays,
          aggregatedRetention: config.archival.aggregatedDataRetentionDays,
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

      if (this.archiveJob) {
        this.archiveJob.stop();
        logger.info('Stopped scheduled jobs');
      }

      if (this.server) {
        this.server.close(() => logger.info('HTTP server closed'));
      }

      try {
        await mongodbService.disconnect();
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

const service = new ArchivalServiceApp();
service.start();
