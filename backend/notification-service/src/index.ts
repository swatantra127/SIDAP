import express, { Application } from 'express';
import config from './config';
import logger from './utils/logger';
import kafkaService from './services/kafka.service';
import notificationProcessor from './processors/notification.processor';
import { metricsHandler } from './utils/metrics';

class NotificationService {
  private app: Application;
  private server: any;

  constructor() {
    this.app = express();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        service: config.serviceName,
        timestamp: new Date().toISOString(),
        dependencies: {
          kafka: kafkaService.isReady(),
        },
      });
    });

    this.app.get('/health/readiness', (req, res) => {
      res.status(kafkaService.isReady() ? 200 : 503).json({
        status: kafkaService.isReady() ? 'ready' : 'not ready',
      });
    });

    this.app.get('/health/liveness', (req, res) => {
      res.status(200).json({ status: 'alive' });
    });

    if (config.metrics.enabled) {
      this.app.get(config.metrics.path, metricsHandler);
    }
  }

  private async connectServices(): Promise<void> {
    try {
      await kafkaService.connect();
      
      await kafkaService.subscribe(
        config.kafka.topics.alerts,
        async (alertEvent) => {
          await notificationProcessor.processAlert(alertEvent);
        }
      );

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
          channels: {
            email: config.email.enabled,
            sms: config.sms.enabled,
            slack: config.slack.enabled,
            webhook: config.webhook.enabled,
          },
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
        await kafkaService.disconnect();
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

const service = new NotificationService();
service.start();
